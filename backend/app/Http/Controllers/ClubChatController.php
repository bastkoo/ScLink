<?php

namespace App\Http\Controllers;

use App\Services\SocialActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ClubChatController extends Controller
{
    private static function messages(int $uid)
    {
        return DB::table('club_messages as x')->join('club_members as m', 'm.club_id', '=', 'x.club_id')->where('m.user_id', $uid)
            ->whereRaw("x.sent_at >= (m.joined_at at time zone 'Asia/Ho_Chi_Minh')");
    }

    public static function unread(int $uid): int
    {
        return self::messages($uid)->where('x.sender_id', '<>', $uid)->whereColumn('x.id', '>', 'm.chat_read')->count();
    }

    public static function peer(int $uid)
    {
        $club = DB::table('clubs as c')->join('club_members as m', 'm.club_id', '=', 'c.id')->where('m.user_id', $uid)
            ->selectRaw("c.id as club_id,-1-c.id as id,c.name as full_name,c.logo as avatar,'Nhóm CLB' as username")->first();
        if (! $club) {
            return null;
        }
        $last = self::messages($uid)->where('x.club_id', $club->club_id)->orderByDesc('x.id')->selectRaw("x.sender_id,x.content,x.sent_at at time zone 'UTC' as created_at")->first();

        return (object) array_merge((array) $club, (array) $last, ['unread' => self::unread($uid), 'me' => $uid]);
    }

    private function members(int $id)
    {
        return DB::table('club_members as m')->join('users as u', 'u.id', '=', 'm.user_id')->leftJoin('user_profiles as p', 'p.user_id', '=', 'u.id')
            ->where('m.club_id', $id)->get(['u.id', 'u.username', 'p.avatar', 'p.full_name', 'm.chat_read']);
    }

    public function history(Request $request, int $id)
    {
        $uid = $request->user()->id;
        $request->validate(['before' => 'sometimes|integer|min:1']);
        $peer = self::peer($uid);
        abort_unless($peer?->club_id === $id, 403);
        $lines = self::messages($uid)->where('x.club_id', $id)->leftJoin('user_profiles as p', 'p.user_id', '=', 'x.sender_id')->join('users as u', 'u.id', '=', 'x.sender_id')
            ->when($request->filled('before'), fn ($q) => $q->where('x.id', '<', $request->integer('before')))
            ->selectRaw("x.id,x.wolf_id,x.content,x.sender_id,x.sent_at at time zone 'UTC' as created_at,coalesce(nullif(p.full_name,''),u.username) as author")
            ->orderByDesc('x.id')->limit(21)->get();

        return response()->json(['peer' => $peer, 'members' => $this->members($id), 'more' => $lines->count() > 20, 'items' => $lines->take(20)->reverse()->values()])->header('Cache-Control', 'private, no-store');
    }

    public function write(Request $request, int $id)
    {
        $uid = $request->user()->id;
        $read = $request->is('*/read');
        $request->validate($read ? ['message' => 'required|integer|min:1'] : ['content' => 'required|string|max:3000']);

        return DB::transaction(function () use ($uid, $request, $id, $read) {
            DB::table('clubs')->where('id', $id)->lockForUpdate()->firstOrFail();
            $member = DB::table('club_members')->where(['club_id' => $id, 'user_id' => $uid]);
            abort_unless($member->exists(), 403);
            if ($read) {
                $mid = $request->integer('message');
                abort_unless(self::messages($uid)->where('x.id', $mid)->exists(), 404);
                if (! $member->where('chat_read', '<', $mid)->update(['chat_read' => $mid])) {
                    return response()->json(['ok' => true]);
                }
            } else {
                DB::table('club_messages')->insert(['club_id' => $id, 'sender_id' => $uid, 'content' => $request->input('content')]);
            }

            return response()->json(['ok' => true], $read ? 200 : 201)->header('X-Activity',SocialActivity::signal($this->members($id)->pluck('id')->all()));
        });
    }
}
