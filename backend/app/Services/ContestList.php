<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ContestList
{
    public static function schedule(bool $history)
    {
        return DB::table('competitions')->whereIn('status', $history ? ['open','ongoing','finished'] : ['open','ongoing'])
            ->when(! $history, fn ($q) => $q->where('end_at', '>', now('UTC')))
            ->orderBy('start_at')->orderBy('id')->get(['id','status','start_at','end_at']);
    }

    public static function page(Request $request, iterable $schedule): array
    {
        $history = $request->boolean('history');
        $paged = $history && $request->has('page');
        $filter = $paged ? $request->input('phase', 'all') : 'all';
        abort_unless(in_array($filter, ['all','live','soon','past'], true), 422);
        $now = now('UTC')->toDateTimeString();
        $groups = ['live' => [], 'soon' => [], 'past' => []];
        foreach ($schedule as $row) {
            $phase = $row->status === 'finished' || $row->end_at <= $now ? 'past'
                : ($row->start_at <= $now ? 'live' : 'soon');
            if ($history || $phase !== 'past') {
                $groups[$phase][$row->id] = $row->end_at;
            }
        }
        arsort($groups['past']);
        $ids = array_keys($filter === 'all' ? $groups['live'] + $groups['soon'] + $groups['past'] : $groups[$filter]);
        $counts = ['all' => array_sum(array_map('count', $groups))] + array_map('count', $groups);
        $page = max(1, min($request->integer('page', 1), (int) ceil(count($ids) / 5)));
        if ($paged) {
            $ids = array_slice($ids, ($page - 1) * 5, 5);
        }
        $cards = $ids ? ReadCache::get('races signup', 'cards:'.hash('sha256', implode(',', $ids)), 60, function () use ($ids) {
            $medals = DB::table('competition_medals as m')->join('badges as b', 'm.badge_id', '=', 'b.id')
                ->whereIn('m.competition_id', $ids)->get(['m.competition_id', 'm.medal', 'b.image_url'])->groupBy('competition_id');
            return DB::table('competitions')->whereIn('id', $ids)->whereIn('status', ['open','ongoing','finished'])
                ->select('id','title','format','season','trophy','room_size_1','room_size_2','room_size_3','cup_minutes','cup_sch','cup_beans','cup_rules','rules_text','status','description','start_at','end_at','max_participants','prizes')
                ->selectRaw("(SELECT COUNT(*) FROM competition_registrations r WHERE r.competition_id=competitions.id AND r.status <> 'cancelled') AS occupied")
                ->selectRaw('(SELECT COUNT(*) FROM competition_questions q WHERE q.competition_id=competitions.id AND q.archived_at IS NULL) AS questions')
                ->get()->mapWithKeys(fn ($c) => [$c->id => array_merge((array) $c, [
                    'prizes' => json_decode($c->prizes ?? 'null'),
                    'medals' => $medals->get($c->id, collect())->pluck('image_url', 'medal'),
                ])])->all();
        }) : [];

        $personal = collect();
        if ($ids && ($user = $request->user())) {
            $personal = DB::table('competition_registrations as r')->where('r.user_id', $user->id)
                ->whereIn('r.competition_id', $ids)->where('r.status', '<>', 'cancelled')
                ->select('r.competition_id')->selectRaw('(SELECT s.status FROM competition_submissions s WHERE s.competition_id=r.competition_id AND s.user_id=r.user_id ORDER BY s.id DESC LIMIT 1) AS attempt')
                ->get()->keyBy('competition_id');
        }
        $contests = [];
        foreach ($ids as $id) {
            if (isset($cards[$id])) {
                $contests[] = $cards[$id] + ['registered' => $personal->has($id), 'attempt' => $personal->get($id)?->attempt];
            }
        }

        return ['contests' => $contests, 'counts' => $counts, 'page' => $page, 'phase' => $filter];
    }
}
