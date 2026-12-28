<?php

namespace App\Services;

use Closure;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

final class ReadCache
{
    // A small local revision per domain is shared by Redis and the file fallback.
    // All PHP workers must share the same storage/framework/cache directory.
    private const SOURCES = [
        'unread' => 'messages conversation_members conversations club_messages club_members message_blocks clubs',
        'bell' => 'friendships notification_reads mentions post_comments posts post_likes comment_likes club_pending clubs content_reports user_badges badges users',
        'feed' => 'posts post_comments post_images post_likes comment_likes post_hashtags like_rewards',
        'roster' => 'competition_registrations users user_profiles competitions',
        'people' => 'users user_profiles user_roles roles role_permissions permissions clubs club_members',
        'clubs' => 'clubs club_members club_points club_settings',
        'news' => 'announcements seasonal_effect',
        'portal' => 'announcements seasonal_effect missions posts post_comments post_images competitions',
        'statistics' => 'posts post_comments club_rewards user_badges badges competition_medals competitions',
        'shelf' => 'competitions cup_entries cup_gifts',
        'pets' => 'pets',
        'school' => 'schools classes grades subjects grade_subjects',
        'races' => 'competitions competition_questions badges competition_medals',
        'results' => 'competition_submissions competition_answers',
        'signup' => 'competition_registrations',
    ];

    private static function revisions()
    {
        return Cache::store(app()->runningUnitTests() ? 'array' : 'file');
    }

    private static function revision(string $domain): string
    {
        $key = 'revision:'.$domain;
        $attributes = request()->attributes;
        if (! $attributes->has($key)) {
            $attributes->set($key, self::revisions()->remember($key, 172800,
                static fn () => bin2hex(random_bytes(12))));
        }

        return $attributes->get($key);
    }

    public static function written(QueryExecuted $event): void
    {
        if (! preg_match('/^\s*(?:insert\s+into|update|delete\s+from|truncate(?:\s+table)?)\s+"?(\w+)/i', $event->sql, $match)) {
            return;
        }
        foreach (self::SOURCES as $domain => $tables) {
            if (in_array($match[1], explode(' ', $tables), true)) {
                $event->connection->afterCommit(static function () use ($domain) {
                    try {
                        $key = 'revision:'.$domain;
                        request()->attributes->remove($key);
                        self::revisions()->put($key, bin2hex(random_bytes(12)), 172800);
                    } catch (Throwable $e) {
                        report($e);
                    }
                });
            }
        }
    }

    public static function get(string $domains, string $key, int $ttl, Closure $read): mixed
    {
        // Never publish an uncommitted snapshot, or serve a stale value in a transaction.
        if (DB::transactionLevel()) {
            return $read();
        }
        $versions = [];
        foreach (explode(' ', $domains) as $domain) {
            $versions[] = self::revision($domain);
        }
        $suffix = hash('sha256', implode(':', $versions));
        return Cache::remember("read:v1:$key:$suffix", $ttl, $read);
    }
}
