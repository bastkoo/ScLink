<?php

namespace App\Services;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class BoardStream
{
    public static function page(int $user, ?string $cursor, bool $preview = false): array
    {
        $posts = DB::table('posts')->where('status', 'published')->whereIn('post_type', ['chat', 'confession'])->orderByDesc('id');
        $ids = [];
        if ($cursor) {
            try {
                $state = json_decode(Crypt::decryptString($cursor), true);
            } catch (DecryptException) {
                abort(422);
            }
            abort_unless(($state['user'] ?? null) === $user && isset($state['at'],$state['seen'],$state['fresh']), 422);
        } else {
            $ids = (clone $posts)->limit(3)->pluck('id')->all();
            if (count($ids) < 3) {
                return [$ids, null];
            }
            $state = ['user' => $user, 'at' => DB::scalar('SELECT clock_timestamp()'), 'fresh' => $ids[2], 'seen' => $ids[2]];
        }
        // Freeze read classification while the client scrolls and writes new impressions.
        $read = DB::table('feed_reads')->where('user_id', $user)->where('first_seen_at', '<=', $state['at'])->select('post_id');
        $fresh = (clone $posts)->where('id', '<', $state['fresh'])->whereNotIn('id', $read)->limit(11)->pluck('id')->all();
        $seen = (clone $posts)->where('id', '<', $state['seen'])->whereIn('id', $read)->limit(11)->pluck('id')->all();
        $mix = [];
        while (count($ids) + count($mix) < 10 && ($fresh || $seen)) {
            $useRead = $seen && (! $fresh || in_array(count($ids) + count($mix), [3, 7], true));
            if ($useRead) {
                $mix[] = $state['seen'] = array_shift($seen);
            } else {
                $mix[] = $state['fresh'] = array_shift($fresh);
            }
        }
        foreach (array_chunk($mix, 3) as $group) {
            shuffle($group);
            array_push($ids, ...$group);
        }

        return [$ids, !$preview && ($fresh || $seen) ? Crypt::encryptString(json_encode($state)) : null];
    }
}
