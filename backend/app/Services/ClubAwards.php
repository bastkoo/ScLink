<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

final class ClubAwards
{
    public static function year(): int
    {
        return now('Asia/Ho_Chi_Minh')->year;
    }

    public static function settle(): void
    {
        $current = self::year();
        if (DB::table('club_settings')->value('next_year') >= $current) {
            return;
        }
        DB::transaction(function () use ($current) {
            DB::statement('LOCK TABLE club_members,club_points IN SHARE ROW EXCLUSIVE MODE');
            $config = DB::table('club_settings')->lockForUpdate()->first();
            for ($year = $config->next_year; $year < $current; $year++) {
                self::award($year, json_decode($config->beans), json_decode($config->rewards_sch));
            }
            DB::table('club_settings')->where('id', 1)->update(['next_year' => $current]);
            DB::table('club_departures')->delete();
            DB::table('club_reversals')->delete();
        }, 3);
    }

    private static function award(int $year, array $beans, array $schRewards): void
    {
        $end = ($year + 1).'-01-01';
        $members = DB::select(<<<'SQL'
 WITH roster AS (
 SELECT club_id,user_id FROM club_members WHERE joined_at < ?
 UNION ALL SELECT club_id,user_id FROM club_departures WHERE joined_at < ? AND left_at >= ?
 ), scores AS (
 SELECT club_id,amount,created_at FROM club_points
 UNION ALL SELECT club_id,amount,created_at FROM club_reversals WHERE removed_at >= ?
 ), ranked AS (
 SELECT c.club_id,row_number() OVER (ORDER BY coalesce(sum(s.amount),0) DESC,c.club_id) AS place
 FROM (SELECT DISTINCT club_id FROM roster) c LEFT JOIN scores s
 ON s.club_id=c.club_id AND s.created_at>=? AND s.created_at<?
 GROUP BY c.club_id
 )
 SELECT * FROM ranked JOIN roster USING(club_id) WHERE place<=20 ORDER BY user_id
 SQL, [$end, $end, $end, $end, "$year-01-01", $end]);
        foreach ($members as $m) {
            $i = min($m->place - 1, $m->place <= 10 ? 3 : 4);
            $sch = $schRewards[$i];
            $id = $m->user_id;
            DB::table('club_rewards')->insert(['user_id' => $id, 'season' => $year, 'club_id' => $m->club_id, 'place' => $m->place, 'beans' => $beans[$i], 'sch' => $sch]);
            if ($beans[$i]) {
                PetCare::grant($id, $beans[$i], "club-$year");
            }
            if (! $sch) {
                continue;
            }
            DB::statement('INSERT INTO user_points(user_id,sch_points,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET sch_points=user_points.sch_points+excluded.sch_points, updated_at=excluded.updated_at', [$id, $sch, now()]);
            DB::table('point_transactions')->insert(['user_id' => $id, 'point_type' => 'sch', 'transaction_type' => 'reward', 'amount' => $sch, 'balance_after' => PetCare::sch($id), 'reference_type' => 'club_year', 'reference_id' => $year, 'reason' => "Top $m->place CLB $year", 'created_at' => now()]);
        }
    }
}
