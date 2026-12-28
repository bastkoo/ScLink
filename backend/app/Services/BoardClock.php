<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

final class BoardClock
{
    public const RULE = 'sometimes|integer|in:3,5,10,15,30';

    public static function start(int $minutes): array
    {
        $ms = $minutes * 60000;
        return ['minutes'=>$minutes,'host_ms'=>$ms,'guest_ms'=>$ms,
            'deadline_ms'=>now()->getTimestampMs()+$ms,'timed_out'=>false];
    }

    public static function expire(?int $id = null): void
    {
        $now = now()->getTimestampMs();
        // Recheck the deadline in the same UPDATE that awards the point.
        $hostTurn = '(jsonb_array_length(moves) % 2 = 0)';
        DB::table('board_games')->when($id,fn ($q) => $q->where('id',$id))
            ->where('status','playing')->where('deadline_ms','<=',$now)
            ->update([
                'winner_id'=>DB::raw("CASE WHEN $hostTurn THEN guest_id ELSE host_id END"),
                'host_score'=>DB::raw("host_score + CASE WHEN $hostTurn THEN 0 ELSE 1 END"),
                'guest_score'=>DB::raw("guest_score + CASE WHEN $hostTurn THEN 1 ELSE 0 END"),
                'host_ms'=>DB::raw("CASE WHEN $hostTurn THEN 0 ELSE host_ms END"),
                'guest_ms'=>DB::raw("CASE WHEN $hostTurn THEN guest_ms ELSE 0 END"),
                'status'=>'won','deadline_ms'=>null,'timed_out'=>true,'ready_until'=>$now+15000,'updated_at'=>now(),
            ]);
    }
}
