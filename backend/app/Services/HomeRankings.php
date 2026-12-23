<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

final class HomeRankings
{
    public static function get(): array
    {
        $month = now('Asia/Ho_Chi_Minh')->startOfMonth();
        $load = fn () => [
            'year' => $month->year, 'month' => $month->month,
            'tags' => Hashtags::yearPosts()->whereIn('p.post_type', ['qa', 'chat', 'confession'])
                ->selectRaw('h.tag,count(*) as total')->groupBy('h.tag')->orderByDesc('total')->orderBy('h.tag')->limit(10)->get(),
            'monthly' => self::top($month->toDateString(), $month->copy()->addMonth()->toDateString()),
            'overall' => self::top(),
        ];
        if (app()->runningUnitTests()) {
            return $load();
        }

        return Cache::remember('home-ranks-'.$month->format('Y-m'), 60, $load);
    }

    private static function top(?string $start = null, ?string $end = null)
    {
        $top = DB::table('like_rewards as l')->join('users as u', 'u.id', '=', 'l.recipient')->where('u.status', 'active')
            ->when($start, fn ($q) => $q->where('l.day', '>=', $start)->where('l.day', '<', $end))
            ->selectRaw('u.id,u.username,count(*) as total')->groupBy('u.id')->orderByDesc('total')->orderBy('u.id')->limit(10);

        return DB::query()->fromSub($top, 'r')->leftJoin('user_profiles as p', 'p.user_id', '=', 'r.id')
            ->orderByDesc('r.total')->orderBy('r.id')->get(['r.*', 'p.avatar']);
    }
}
