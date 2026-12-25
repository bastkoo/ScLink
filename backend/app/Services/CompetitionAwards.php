<?php

namespace App\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class CompetitionAwards
{
    private const MEDALS = ['gold', 'silver', 'bronze'];

    public static function standings(object $race): Collection
    {
        $id = $race->id;
        $entries = DB::table('competition_submissions as s')->where('s.competition_id', $id);
        // Subtract only the waiting time already spent, even during the current question.
        $now = now('UTC')->min($race->end_at)->getTimestampMs();
        $start = strtotime($race->start_at.' UTC') * 1000;

        return $entries->join('users as u', 'u.id', '=', 's.user_id')
            ->leftJoin('user_profiles as profile', 'profile.user_id', '=', 'u.id')
            ->whereIn('s.status', ['graded', 'in_progress'])
            ->select('u.username', 'profile.avatar', 's.user_id', 's.started_at', 's.submitted_at', 's.saved_ms', 's.waiting_until')
            ->selectRaw("CASE WHEN s.status='graded' THEN s.score ELSE (SELECT COALESCE(SUM(earned_points),0) FROM competition_answers WHERE submission_id=s.id) END AS total")
            ->get()->map(function ($r) use ($now, $start) {
                if ($r->saved_ms === null) {
                    $elapsed = ($r->submitted_at ? strtotime($r->submitted_at.' UTC') * 1000 : $now) - strtotime($r->started_at.' UTC') * 1000;
                } else {
                    $until = $r->waiting_until ? strtotime($r->waiting_until.' UTC') * 1000 : 0;
                    $elapsed = max($now, $until) - $start - $r->saved_ms;
                }

                return ['name' => $r->username, 'avatar' => $r->avatar, 'user_id' => $r->user_id,
                    'score' => (float) $r->total, 'seconds' => max(0, $elapsed) / 1000];
            })
            ->sortBy([['score', 'desc'], ['seconds', 'asc'], ['name', 'asc'], ['user_id', 'asc']])->unique('user_id')->values();

    }

    public static function distribute(?int $participant = null, ?int $contest = null): int
    {
        $pending = DB::table('competitions as c')
            ->join('competition_medals as m', 'm.competition_id', '=', 'c.id')
            ->whereIn('c.status', ['open', 'ongoing', 'finished'])
            ->where(fn ($q) => $q->where('c.status', 'finished')->orWhere('c.end_at', '<=', now('UTC')))
            ->when($contest, fn ($q) => $q->where('c.id', $contest))
            ->when($participant, fn ($q) => $q->whereExists(fn ($query) => $query->selectRaw('1')
                ->from('competition_submissions as p')->whereColumn('p.competition_id', 'c.id')->where('p.user_id', $participant)))
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('user_badges as ub')->whereColumn('ub.badge_id', 'm.badge_id'))
            ->whereRaw("(SELECT count(DISTINCT s.user_id) FROM competition_submissions s WHERE s.competition_id=c.id AND s.status IN ('graded','in_progress')) >= CASE m.medal WHEN 'gold' THEN 1 WHEN 'silver' THEN 2 ELSE 3 END")
            ->distinct()->pluck('c.id');

        $unpaid = DB::table('competitions as c')->whereNotNull('prizes')->whereNull('prizes_paid_at')
            ->whereIn('c.status', ['open', 'ongoing', 'finished'])
            ->where(fn ($q) => $q->where('c.status', 'finished')->orWhere('c.end_at', '<=', now('UTC')))
            ->when($contest, fn ($q) => $q->where('c.id', $contest))
            ->when($participant, fn ($q) => $q->whereExists(fn ($s) => $s->selectRaw('1')->from('competition_submissions as p')
                ->whereColumn('p.competition_id', 'c.id')->where('p.user_id', $participant)))
            ->pluck('c.id');
        $pending = $pending->merge($unpaid)->unique();
        $added = 0;
        foreach ($pending as $id) {
            $added += DB::transaction(function () use ($id) {
                $race = DB::table('competitions')->lockForUpdate()->find($id);
                if (! $race || ! in_array($race->status, ['open', 'ongoing', 'finished']) ||
                    ($race->status !== 'finished' && now('UTC')->lt($race->end_at))) {
                    return 0;
                }
                $medals = DB::table('competition_medals')->where('competition_id', $id)->pluck('badge_id', 'medal');
                $given = DB::table('user_badges')->whereIn('badge_id', $medals->values())->pluck('badge_id');
                $awards = [];
                $prizes = $race->prizes_paid_at ? null : json_decode($race->prizes, true);
                foreach (self::standings($race)->take(3) as $rank => $winner) {
                    if ($prizes) {
                        RewardCredit::give($winner['user_id'], $prizes[$rank]['beans'], $prizes[$rank]['sch'], 'competition', $id, 'TOP '.($rank+1).' · Cuộc thi vui');
                    }
                    $badge = $medals->get(self::MEDALS[$rank]);
                    if (! $badge || $given->contains($badge)) {
                        continue;
                    }
                    $awards[] = ['user_id' => $winner['user_id'], 'badge_id' => $badge, 'earned_at' => now('UTC')->min($race->end_at), 'is_displayed' => true];
                }

                if ($prizes) {
                    DB::table('competitions')->where('id', $id)->update(['prizes_paid_at' => now()]);
                }
                return $awards ? DB::table('user_badges')->insertOrIgnore($awards) : 0;
            });
        }

        return $added;
    }
}
