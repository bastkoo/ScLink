<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class Hashtags
{
    public static function sync(object $post): void
    {
        $text = $post->content;
        if (str_starts_with($text, 'SL1:')) {
            $parts = json_decode(substr($text, 4), true);
            if (is_array($parts)) {
                $text = '';
                foreach ($parts as $part) {
                    $text .= is_array($part) && ($part[0] ?? '') === 't' && is_string($part[1] ?? null) ? $part[1] : ' ';
                }
            }
        }
        if (($post->post_type ?? null) === 'confession') {
            // The generated issue number and submission references are not topics.
            $text = preg_replace('/^(?:CONFESTION #\d+|#CFS\d+)[ \t]*$/mi', '', $text);
        }
        $text = preg_replace('/\$\$.*?\$\$|\$[^$\n]+\$/s', ' ', $post->title.' '.$text);
        preg_match_all('/(?<![\pL\pN_#])#([\pL\pM\pN_]{1,64})(?![\pL\pM\pN_])/u', $text, $matches);
        $tags = array_unique(array_map('mb_strtolower', $matches[1]));
        DB::table('post_hashtags')->where('post_id', $post->id)->delete();
        if ($tags) {
            DB::table('post_hashtags')->insert(array_map(fn ($tag) => [
                'post_id' => $post->id, 'tag' => $tag, 'normalized' => Str::ascii($tag, 'vi'),
            ], array_values($tags)));
        }
    }

    public static function yearPosts()
    {
        $start = now('Asia/Ho_Chi_Minh')->startOfYear();
        return DB::table('post_hashtags as h')->join('posts as p', 'p.id', '=', 'h.post_id')
            ->where('p.status', 'published')->where('p.created_at', '>=', $start->copy()->utc())
            ->where('p.created_at', '<', $start->copy()->addYear()->utc());
    }
}
