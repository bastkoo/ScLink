<?php

namespace App\Services;

use App\Models\Post;
use Illuminate\Support\Facades\DB;

class Confessions
{
    // Caller holds a transaction. Serialize numbering and publication together.
    public static function number(Post $post, array $sources): void
    {
        DB::select('SELECT pg_advisory_xact_lock(82451511)');
        $number = 1 + (int) DB::table('posts')->max('confession_number');
        $post->confession_number = $number;
        $parts = [['t', "CONFESTION #$number\n", 1]];
        $rich = false;
        foreach ($sources as $source) {
            $parts[] = ['t', "\n#CFS".$source->id."\n", 1];
            $text = $source->content;
            $nodes = str_starts_with($text, 'SL1:') ? json_decode(substr($text, 4), true) : null;
            if (is_array($nodes) && array_is_list($nodes)) {
                foreach ($nodes as $node) {
                    if (! is_array($node) || ! is_string($node[1] ?? null)) {
                        continue;
                    }
                    if (($node[0] ?? null) === 't') {
                        $parts[] = ['t', $node[1], (int) ($node[2] ?? 0)];
                    }
                    if (($node[0] ?? null) === 'm') {
                        $parts[] = ['m', $node[1]];
                    }
                }
                $rich = true;
            } else {
                $parts[] = ['t', $text, 0];
            }
            $parts[] = ['t', "\n", 0];
        }
        $parts[] = ['t', "\n#confestion", 1];
        $post->content = $rich ? 'SL1:'.json_encode($parts, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) : implode('', array_column($parts, 1));
        $post->save();
    }

    public static function review(array $ids, int $admin, bool $approve): ?Post
    {
        return DB::transaction(function () use ($ids, $admin, $approve) {
            $sources = Post::where('post_type', 'confession')->where('status', 'hidden')
                ->whereIn('id', $ids)->whereIn('id', DB::table('confession_reviews')->whereNull('approved')->select('post_id'))
                ->with('images')->orderBy('id')->lockForUpdate()->get();
            abort_unless($sources->count() === count($ids), 409);
            $publication = null;
            if ($approve) {
                $publication = new Post(['post_type' => 'confession', 'user_id' => $admin, 'status' => 'published', 'is_anonymous' => true]);
                self::number($publication, $sources->all());
                $position = 0;
                foreach ($sources as $source) {
                    foreach ($source->images->sortBy('sort_order') as $image) {
                        $publication->images()->create(['image_url' => $image->image_url, 'sort_order' => $position++]);
                    }
                }
                SocialActivity::mention($publication);
            } else {
                Post::whereIn('id', $ids)->update(['status' => 'deleted']);
            }
            $count = DB::table('confession_reviews')->whereIn('post_id', $ids)->whereNull('approved')->update([
                'approved' => $approve, 'reviewed_at' => now(), 'reviewer_id' => $admin, 'published_post_id' => $publication?->id,
            ]);
            abort_unless($count === count($ids), 409);

            return $publication;
        });
    }
}
