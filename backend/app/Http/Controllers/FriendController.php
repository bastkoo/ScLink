<?php

namespace App\Http\Controllers;

use App\Services\SocialActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FriendController extends Controller
{
    private static function links(int $id)
    {
        return DB::table('friendships as f')
            ->where(fn ($q) => $q->where('f.sender_id',$id)->orWhere('f.recipient_id',$id));
    }

    private static function people(int $id)
    {
        return self::links($id)
            ->join('users as u', fn ($join) => $join->whereRaw(
                'u.id = CASE WHEN f.sender_id = ? THEN f.recipient_id ELSE f.sender_id END', [$id]))
            ->where('u.status','active');
    }

    public static function summary(int $id, ?int $viewer): array
    {
        $counts = self::people($id)->selectRaw('count(f.accepted_at) as total,
            count(*) filter (where f.accepted_at is null and f.recipient_id=?) as incoming',[$id])->first();
        $state = 'none';
        if ($viewer && $viewer !== $id) {
            $link = self::links($id)->where(fn ($q) => $q->where('sender_id',$viewer)->orWhere('recipient_id',$viewer))->first();
            if ($link) {
                $state = $link->accepted_at ? 'friends' : ($link->sender_id === $viewer ? 'sent' : 'received');
            }
        }
        return ['owner'=>$id,'total'=>$counts->total,'incoming'=>$viewer === $id ? $counts->incoming : 0,'state'=>$state];
    }

    public function index(Request $request, int $id)
    {
        $request->validate(['tab'=>'required|in:friends,received,sent','page'=>'integer|min:1|max:100000','q'=>'nullable|string|max:60']);
        $me = $request->user()->id;
        $tab = $request->input('tab');
        abort_unless($me === $id || $tab === 'friends',403);
        abort_unless(DB::table('users')->where(['id'=>$id,'status'=>'active'])->exists(),404);
        $rows = self::people($id)->leftJoin('user_profiles as p','p.user_id','=','u.id');
        if ($tab === 'friends') {
            $rows->whereNotNull('f.accepted_at')->orderByDesc('f.accepted_at');
        } else {
            $rows->whereNull('f.accepted_at')->where($tab === 'received' ? 'f.recipient_id' : 'f.sender_id',$id);
        }
        if ($request->filled('q')) {
            $term = '%'.addcslashes($request->input('q'), '\\%_').'%';
            $rows->where(fn ($q) => $q->where('u.username','ilike',$term)->orWhere('p.full_name','ilike',$term));
        }
        $list = $rows->orderByDesc('f.id')->paginate(15,['u.id','u.username','p.full_name','p.avatar']);
        return response()->json(['me'=>$me,'data'=>$list->items(),'pages'=>$list->lastPage()])
            ->header('Cache-Control','private, no-store');
    }

    public function update(Request $request, int $id)
    {
        $action = $request->validate(['action'=>'required|in:request,cancel,accept,decline,remove'])['action'];
        $me = $request->user()->id;
        if ($id === $me) {
            throw ValidationException::withMessages(['action'=>'Bạn không thể tự kết bạn với mình.']);
        }
        DB::transaction(function () use ($me,$id,$action) {
            $pair = [$me,$id];
            $users = DB::table('users')->whereIn('id',$pair)->where('status','active')->orderBy('id')->lockForUpdate()->get();
            abort_unless($users->count() === 2,404);
            $rows = DB::table('friendships')->whereIn('sender_id',$pair)->whereIn('recipient_id',$pair);
            $link = $rows->first();
            if ($action === 'request') {
                if ($link) {
                    throw ValidationException::withMessages(['action'=>'Hai bạn đã kết bạn hoặc đang có lời mời chờ xử lý.']);
                }
                if (DB::table('message_blocks')->whereIn('user_id',$pair)->whereIn('peer_id',$pair)->exists()) {
                    throw ValidationException::withMessages(['action'=>'Không thể gửi lời mời khi một trong hai người đang chặn tin nhắn.']);
                }
                DB::table('friendships')->insert(['sender_id'=>$me,'recipient_id'=>$id,'created_at'=>now()]);
                return;
            }
            if (!$link || (bool)$link->accepted_at !== ($action === 'remove')) {
                throw ValidationException::withMessages(['action'=>'Trạng thái bạn bè đã thay đổi. Hãy kiểm tra lại.']);
            }
            if ($action !== 'remove') {
                abort_unless($action === 'cancel' ? $link->sender_id === $me : $link->recipient_id === $me,403);
            }
            if ($action === 'accept') {
                $rows->update(['accepted_at'=>now()]);
            } else {
                $rows->delete();
            }
        });
        return response()->json(['ok'=>true])->header('X-Activity',SocialActivity::signal([$me,$id]));
    }
}
