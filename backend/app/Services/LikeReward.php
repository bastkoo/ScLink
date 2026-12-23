<?php

namespace App\Services;

use App\Models\Post;
use App\Models\PostComment;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;

final class LikeReward
{
    public static function device(): string
    {
        $token = request()->cookie('sch_device');
        if (! $token) {
            $token = hash_hmac('sha256', request()->session()->getId(), config('app.key'));
            Cookie::queue('sch_device', $token, 525600, '/', null, request()->isSecure(), true, false, 'lax');
        }

        return hash('sha256', $token);
    }

    public static function record(Post|PostComment $item, int $actor): void
    {
        $uid = $item->user_id;
        if (! $uid) {
            return;
        }
        $day = now('Asia/Ho_Chi_Minh')->toDateString();
        $device = self::device();
        DB::table('users')->where('id', $uid)->lockForUpdate()->firstOrFail();
        $key = ['actor' => $actor, 'kind' => $item instanceof Post ? 'post' : 'comment', 'target' => $item->id];
        if (DB::table('like_rewards')->where($key)->exists()) {
            return;
        }
        $role = Access::displayRole(Access::roles($actor));
        $ordinary = $role === null;
        $sch = match ($role) {
            'Admin','Manager' => 10,'CTV' => 1,default => 0
        };
        $beans = 5;
        if ($ordinary) {
            $earned = DB::table('like_rewards')->where(['recipient' => $uid, 'day' => $day, 'ordinary' => true])->sum('beans');
            $beans = $earned < 5 ? 1 : 0;
        }
        $points = 0;
        $club = DB::table('club_members')->where('user_id', $uid)->value('club_id');
        if ($club && ! DB::table('club_members')->where(['user_id' => $actor, 'club_id' => $club])->exists()) {
            DB::selectOne('SELECT pg_advisory_xact_lock(hashtextextended(?,0))', ["likes:$club:$device:$day"]);
            $used = DB::table('like_rewards')->where(['club_id' => $club, 'device' => $device, 'day' => $day])->where('points', '>', 0)->sum('points');
            $points = max(0, min(10 - $used, 1 + 10 * $sch));
            if ($points) {
                DB::table('club_points')->insert(['club_id' => $club, 'user_id' => $uid, 'amount' => $points, 'kind' => 'heart']);
            }
        }
        $ref = DB::table('like_rewards')->insertGetId($key + compact('device', 'day', 'beans', 'sch', 'points', 'ordinary') + ['recipient' => $uid, 'club_id' => $club]);
        RewardCredit::give($uid,$beans,$sch,'like',$ref,'Nhận lượt thích');
    }
}
