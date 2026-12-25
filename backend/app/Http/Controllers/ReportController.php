<?php

namespace App\Http\Controllers;

use App\Models\Post;
use App\Models\PostComment;
use App\Services\Access;
use App\Services\SocialActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ReportController extends Controller
{
    public function store(Request $request)
    {
        $request->validate(['post_id' => 'required|integer|min:1', 'comment_id' => 'nullable|integer|min:1', 'reason' => 'required|string|max:1000']);
        $uid = $request->user()?->id;
        abort_if($uid && $request->user()->status !== 'active', 403);
        $guest = $uid ? null : session()->remember('feed_guest', fn () => (string) Str::uuid());
        DB::transaction(function () use ($request, $uid, $guest) {
            $post = Post::where('status', 'published')->lockForUpdate()->findOrFail($request->integer('post_id'));
            $comment = $request->filled('comment_id') ? $post->comments()->lockForUpdate()->findOrFail($request->integer('comment_id')) : null;
            $item = $comment ?? $post;
            $ok = DB::table('content_reports')->insertOrIgnore([
                'post_id' => $post->id, 'comment_id' => $comment?->id, 'reporter_id' => $uid, 'guest_id' => $guest,
                'author_id' => $item->user_id, 'reason' => $request->input('reason'), 'content' => $item->content,
                'title' => $post->title, 'images' => json_encode($comment ? [] : $post->images()->orderBy('sort_order')->pluck('image_url')),
                'created_at' => now()]);
            if (! $ok) {
                throw ValidationException::withMessages(['reason' => 'Bạn đã báo cáo nội dung này. Báo cáo đang chờ xử lý.']);
            }
        });

        return response()->json(['ok' => true], 201);
    }

    public function index(Request $request)
    {
        Access::check('posts.moderate');
        $query = DB::table('content_reports as r')
            ->join('posts as p', 'p.id', '=', 'r.post_id')
            ->leftJoin('post_comments as c', 'c.id', '=', 'r.comment_id')
            ->leftJoin('users as a', 'a.id', '=', 'r.author_id')
            ->leftJoin('users as u', 'u.id', '=', 'r.reporter_id')
            ->leftJoin('users as m', 'm.id', '=', 'r.reviewed_by')
            ->selectRaw("r.id,r.post_id,r.comment_id,r.author_id,r.reporter_id,r.reason,r.content,r.title,r.images,r.created_at,r.decision,r.reviewed_at,r.warning_number,p.post_type,u.username as reporter,a.username as author,a.warning_count,m.username as reviewer,
 (p.status <> 'published' OR c.deleted_at IS NOT NULL) as removed,
 CASE WHEN r.comment_id IS NULL THEN p.content ELSE c.content END as current_content");
        $request->boolean('history') ? $query->whereNotNull('r.decision') : $query->whereNull('r.decision');

        return response()->json($query->orderByDesc('r.id')->paginate(10)->through(function ($row) {
            $row->images = json_decode($row->images);

            return $row;
        }))->header('Cache-Control', 'private, no-store');
    }

    public function resolve(Request $request, int $id)
    {
        Access::check('posts.moderate');
        $decision = $request->validate(['decision' => 'required|in:valid,warn'])['decision'];
        $result = DB::transaction(function () use ($request, $id, $decision) {
            $query = DB::table('content_reports')->where('id', $id);
            $target = (clone $query)->firstOrFail();
            $post = Post::lockForUpdate()->findOrFail($target->post_id);
            $r = (clone $query)->lockForUpdate()->first();
            abort_if($r->decision, 409);
            $values = ['reviewed_by' => $request->user()->id, 'reviewed_at' => now()];
            $number = null;
            if ($decision === 'warn') {
                $item = $r->comment_id ? $post->comments()->lockForUpdate()->find($r->comment_id) : $post;
                abort_if(! $item || $post->status !== 'published' || $item->user_id !== $r->author_id, 409);
                if ($r->comment_id) {
                    self::removeComment($item);
                } else {
                    $post->update(['status' => 'deleted']);
                }
                if ($r->author_id) {
                    $number = DB::selectOne('UPDATE users SET warning_count=warning_count+1 WHERE id=? RETURNING warning_count', [$r->author_id])->warning_count;
                } else {
                    $decision = 'removed';
                }
                DB::table('content_reports')->where('post_id', $post->id)->whereNull('decision')->where('id', '<>', $id)
                    ->when($r->comment_id, fn ($q) => $q->where('comment_id', $r->comment_id))
                    ->update($values + ['decision' => 'duplicate']);
            }
            $query->update($values + ['decision' => $decision, 'warning_number' => $number]);

            return ['warning_count' => $number, 'author_id' => $r->author_id];
        }, 3);

        return response()->json($result)->header('X-Activity', SocialActivity::signal([$result['author_id']]));
    }

    public static function removeComment(PostComment $comment): void
    {
        $comment->replies()->update(['parent_id' => $comment->parent_id]);
        $comment->delete();
    }
}
