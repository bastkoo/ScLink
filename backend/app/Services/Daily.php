<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class Daily
{
    public const TYPES = ['daily_checkin', 'login', 'create_post', 'create_qa', 'create_comment', 'like_post', 'connect_friend'];

    public static function today()
    {
        return now('Asia/Ho_Chi_Minh')->startOfDay();
    }

    public static function active()
    {
        return DB::table('missions')->where('mission_type', 'daily')->where('is_active', true)
            ->where(fn ($q) => $q->whereNull('start_at')->orWhere('start_at', '<=', now()))
            ->where(fn ($q) => $q->whereNull('end_at')->orWhere('end_at', '>', now()))
            ->whereIn('action_type', self::TYPES);
    }

    public static function streak($record): int
    {
        return $record && $record->last_active_date?->toDateString() >= self::today()->subDay()->toDateString()
            ? $record->current_streak : 0;
    }

    public static function record(?int $user, string $action, ?int $ref = null): void
    {
        if (! $user) {
            return;
        }
        DB::transaction(function () use ($user, $action, $ref) {
            $tasks = self::active()->where('action_type', $action)->get();
            if ($tasks->isEmpty()) {
                return;
            }
            DB::table('users')->where('id', $user)->lockForUpdate()->first();
            $day = self::today()->toDateString();
            foreach ($tasks as $task) {
                $key = ['user_id' => $user, 'mission_id' => $task->id, 'period_start' => $day];
                $entry = DB::table('user_missions')->where($key)->first();
                if ($entry && $entry->status !== 'in_progress') {
                    continue;
                }
                $id = $entry?->id ?? DB::table('user_missions')->insertGetId($key + [
                    'target' => $task->target_count, 'period_end' => $day, 'created_at' => now(),
                ]);
                $log = ['user_mission_id' => $id, 'action_type' => $action, 'reference_id' => $ref];
                if (DB::table('mission_logs')->where($log)->exists()) {
                    continue;
                }
                DB::table('mission_logs')->insert($log + ['created_at' => now()]);
                $progress = ($entry?->progress ?? 0) + 1;
                $done = $progress >= ($entry?->target ?? $task->target_count);
                DB::table('user_missions')->where('id', $id)->update([
                    'progress' => $progress, 'status' => $done ? 'completed' : 'in_progress',
                    'completed_at' => $done ? now() : null, 'updated_at' => now(),
                ]);
            }
            self::syncStreak($user, $day);
        });
    }

    // A configuration change can add or remove the last outstanding task.
    public static function reconcileToday(): void
    {
        $day = self::today()->toDateString();
        DB::table('user_missions')->where('period_start', $day)->distinct()->select('user_id')
            ->chunkById(200, function ($rows) use ($day) {
                foreach ($rows as $row) {
                    DB::transaction(function () use ($row, $day) {
                        DB::table('users')->where('id', $row->user_id)->lockForUpdate()->first();
                        self::syncStreak($row->user_id, $day);
                    });
                }
            }, 'user_id');
    }

    private static function syncStreak(int $user, string $day): void
    {
        $required = self::active()->pluck('id');
        $completed = DB::table('user_missions')->where('user_id', $user)->where('period_start', $day)
            ->whereIn('mission_id', $required)->whereIn('status', ['completed', 'claimed'])
            ->whereColumn('progress', '>=', 'target')->distinct()->count('mission_id');
        $earned = $required->isNotEmpty() && $completed === $required->count();
        $record = DB::table('user_streaks')->where('user_id', $user)->first();
        if ($earned === ($record?->last_active_date === $day)) {
            return;
        }
        $key = ['user_id' => $user, 'activity_date' => $day];
        if (! $earned) {
            $previous = DB::table('streak_logs')->where('user_id', $user)->where('activity_date', '<', $day)->where('streak_value', '>', 0);
            $last = (clone $previous)->latest('activity_date')->first();
            DB::table('streak_logs')->where($key)->update(['streak_value' => 0]);
            DB::table('user_streaks')->where('user_id', $user)->update([
                'last_active_date' => $last?->activity_date, 'current_streak' => $last?->streak_value ?? 0,
                'longest_streak' => $previous->max('streak_value') ?? 0, 'updated_at' => now(),
            ]);

            return;
        }
        $value = $record?->last_active_date === self::today()->subDay()->toDateString() ? $record->current_streak + 1 : 1;
        DB::table('user_streaks')->updateOrInsert(['user_id' => $user], [
            'last_active_date' => $day, 'current_streak' => $value, 'longest_streak' => max($value, $record?->longest_streak ?? 0), 'updated_at' => now(),
        ]);
        DB::table('streak_logs')->updateOrInsert($key,['streak_value' => $value, 'created_at' => now()]);
    }
}
