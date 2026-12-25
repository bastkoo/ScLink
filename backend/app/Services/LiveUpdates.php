<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Throwable;

final class LiveUpdates
{
    // Only hints leave Laravel. Each recipient reloads the authorized API.
    public static function arena(int $contest, array $users): void
    {
        if (!$users || app()->runningUnitTests()) {
            return;
        }

        DB::afterCommit(static function () use ($contest, $users) {
            try {
                // Predis adds the configured prefix to PUBLISH.
                $channel = 'events';
                Redis::connection('cache')->publish($channel, json_encode([
                    'arena' => $contest, 'users' => array_values(array_unique($users)),
                ]));
            } catch (Throwable) {
                // Clients also refresh at the next deadline and on a short timer.
            }
        });
    }

    // The DB already selected eligible IDs under the contest lock. Redis holds
    // only display data, never eligibility, submitted answers or scores.
    public static function lobby(int $id, int $stage, array $ids, \Closure $load)
    {
        if (app()->runningUnitTests()) {
            return $load();
        }
        sort($ids);
        $key = 'lobby:'.$id.':'.$stage.':'.hash('sha256', implode(',', $ids));
        try {
            $cached = Redis::connection('cache')->get($key);
            if ($cached !== null) {
                return collect(json_decode($cached, false, 512, JSON_THROW_ON_ERROR));
            }
        } catch (Throwable) {
            return $load();
        }
        $players = $load();
        DB::afterCommit(static function () use ($players, $key) {
            try {
                Redis::connection('cache')->setex($key, 8, $players->toJson());
            } catch (Throwable) {
                // A lobby can be rendered directly from PostgreSQL.
            }
        });

        return $players;
    }

    // Only the authenticated caller can refresh their own expiring presence.
    public static function heartbeat(int $user): void
    {
        try {
            if (! Redis::connection('cache')->setex("presence:$user", 55, '1')) {
                throw new \RuntimeException('Presence write failed');
            }
        } catch (Throwable $error) {
            self::reportPresenceError('write', $error);
        }
        // Keep a short-lived copy on the API instance, including when Redis accepts
        // writes but a subsequent read returns an empty result.
        try {
            Cache::store(app()->runningUnitTests() ? 'array' : 'file')->put("presence:$user", true, 55);
        } catch (Throwable $error) {
            self::reportPresenceError('fallback', $error);
        }
    }

    private static function reportPresenceError(string $operation, Throwable $error): void
    {
        if (! app()->bound('presence.error')) {
            app()->instance('presence.error', true);
            error_log(json_encode(['event' => 'presence_redis_error', 'operation' => $operation,
                'exception' => get_class($error)]));
        }
    }

    public static function online(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        $keys = array_map(fn ($id) => "presence:$id", $ids);
        $online = [];
        if (!app()->runningUnitTests()) {
            try {
                $values = Redis::connection('cache')->mget($keys);
                $online = array_filter(array_combine($ids, array_map('boolval', $values)));
            } catch (Throwable $error) {
                self::reportPresenceError('read', $error);
            }
        }
        // A Redis miss is not necessarily an exception. Check only missing IDs.
        $missing = array_diff($ids, array_keys($online));
        if ($missing) {
            try {
                $store = Cache::store(app()->runningUnitTests() ? 'array' : 'file');
                $local = $store->many(array_map(fn ($id) => "presence:$id", $missing));
                foreach ($missing as $id) {
                    $online[$id] = (bool) ($local["presence:$id"] ?? false);
                }
            } catch (Throwable $error) {
                self::reportPresenceError('fallback', $error);
            }
        }

        return $online;
    }
}
