<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

final class RewardCredit
{
    // Caller owns the transaction and the unique reward record.
    public static function give(int $uid, int $beans, int $sch, string $source, int $ref, string $reason): void
    {
        if (! $beans && ! $sch) {
            return;
        }
        DB::table('users')->where('id', $uid)->lockForUpdate()->firstOrFail();
        if ($beans) {
            PetCare::grant($uid, $beans, "$source-$ref");
        }
        if (! $sch) {
            return;
        }
        if ($source === 'like') {
            DB::statement("SET LOCAL scholink.like_reward = 'on'");
        }
        DB::statement('INSERT INTO user_points(user_id,sch_points,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET sch_points=user_points.sch_points+excluded.sch_points, updated_at=excluded.updated_at', [$uid, $sch, now()]);
        if ($source === 'like') {
            DB::statement("SET LOCAL scholink.like_reward = 'off'");
        }
        DB::table('point_transactions')->insert(['user_id' => $uid, 'point_type' => 'sch', 'transaction_type' => 'reward', 'amount' => $sch, 'balance_after' => PetCare::sch($uid), 'reference_type' => $source, 'reference_id' => $ref, 'reason' => $reason, 'created_at' => now()]);
    }
}
