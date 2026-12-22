<?php

namespace App\Services;

use App\Models\Post;
use App\Models\PostComment;
use Illuminate\Support\Facades\DB;

class SocialActivity
{
    public static function channel(int $user): string
    {
        return hash_hmac('sha256', 'activity:'.$user, config('app.key'));
    }

    // One-time routing tags keep anonymous recipients out of public responses.
    public static function signal(array $users): string
    {
        $salt = bin2hex(random_bytes(16));
        $tags = [];
        foreach (array_unique(array_filter($users)) as $id) {
            $tags[] = hash_hmac('sha256', $salt, self::channel($id));
        }
        return implode('.', [$salt, ...$tags]);
    }

    public static function recipients(Post|PostComment $item): string
    {
        $post = $item instanceof Post ? $item : $item->post;
        $comment = $item instanceof PostComment ? $item : null;
        $ids = DB::table('mentions')->where('post_id', $post->id)
            ->where('comment_id', $comment?->id)->pluck('user_id')->all();
        if ($comment) {
            $ids[] = $post->user_id;
            $ids[] = $comment->parent?->user_id;
        }

        return self::signal(array_diff($ids, [$item->user_id]));
    }

    public static function hearts(int $id): int
    {
        return DB::table('comment_likes as l')->join('post_comments as c', 'c.id', '=', 'l.comment_id')
            ->join('posts as p', 'p.id', '=', 'c.post_id')->where('p.status', 'published')
            ->where('c.user_id', $id)->where('l.user_id', '<>', $id)->count();
    }

    public static function days(int $id)
    {
        return DB::table('post_comments as c')->join('posts as p', 'p.id', '=', 'c.post_id')
            ->where('p.status', 'published')->where('c.user_id', $id)
            ->whereRaw("c.created_at >= (current_timestamp at time zone 'UTC') - interval '372 days'")
            ->selectRaw("((c.created_at at time zone 'UTC') at time zone 'Asia/Ho_Chi_Minh')::date as day, count(*) as total")
            ->groupBy('day')->pluck('total', 'day');
    }

    public static function mention(Post|PostComment $item): void
    {
        $text = $item->content;
        if (str_starts_with($text, 'SL1:')) {
            $parts = json_decode(substr($text, 4), true);
            if (is_array($parts)) {
                $text = '';
                foreach ($parts as $part) {
                    $text .= is_array($part) && ($part[0] ?? '') === 't' && is_string($part[1] ?? null) ? $part[1] : ' ';
                }
            }
        }
        $text = preg_replace('/\$\$.*?\$\$|\$[^$\n]+\$/s', ' ', $text);
        preg_match_all('/(?<![\pL\pN_@])@([a-zA-Z0-9_-]{1,50})(?![\pL\pN_-])/u', $text, $matches);
        $names = array_unique($matches[1]);
        if (!$names) return;
        $rows = DB::table('users')->where('status', 'active')->whereIn('username', $names)
            ->when($item->user_id, fn ($q) => $q->where('id', '<>', $item->user_id))
            ->pluck('id')->map(fn ($id) => [
                'user_id' => $id, 'post_id' => $item->post_id ?? $item->id,
                'comment_id' => $item instanceof PostComment ? $item->id : null,
            ]);
        if ($rows->isNotEmpty()) DB::table('mentions')->insert($rows->all());
    }
}
