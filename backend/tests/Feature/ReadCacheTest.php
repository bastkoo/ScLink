<?php

namespace Tests\Feature;

use App\Services\ReadCache;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReadCacheTest extends TestCase
{
    public function test_cache_revisions_follow_commit_and_not_rollback(): void
    {
        $calls = 0;
        $read = function () use (&$calls) {
            return ++$calls;
        };
        // Simulate the DB event without changing any real content.
        $write = fn () => event(new QueryExecuted('update "posts" set "status" = ?', ['hidden'], 1, DB::connection()));
        $get = fn () => ReadCache::get('feed people', 'probe', 60, $read);
        $this->assertSame(1, $get());
        $this->assertSame(1, $get());
        DB::beginTransaction();
        try {
            $write();
            $this->assertSame(2, $get());
        } finally {
            DB::rollBack();
        }
        $this->assertSame(1, $get());
        DB::transaction($write);
        $this->assertSame(3, $get());
        $this->assertSame(3, $get());
        $write();
        $this->assertSame(4, $get());
    }

    public function test_page_size_and_phase_filters(): void
    {
        DB::beginTransaction();
        try {
            $user = \App\Models\User::factory()->create();
            for ($i = 0; $i < 7; ++$i) {
                DB::table('competitions')->insert(['creator_id' => $user->id, 'title' => "Test $i",
                    'status' => 'open', 'start_at' => now('UTC')->addDay(), 'end_at' => now('UTC')->addDays(2),
                    'duration_minutes' => 10, 'max_participants' => 10]);
            }
            $url = '/api/v1/community?history=1&phase=soon&page=';
            $first = $this->getJson($url.'1')->assertOk()->assertJsonCount(5, 'contests');
            $next = $this->getJson($url.'2')->assertOk()->assertJsonPath('page', 2);
            $this->assertGreaterThanOrEqual(7, $first->json('counts.soon'));
            $this->assertNotEmpty($next->json('contests'));
            $this->assertEmpty(array_intersect($first->json('contests.*.id'), $next->json('contests.*.id')));
        } finally {
            DB::rollBack();
        }
    }
}
