<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class PresenceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_presence_requires_an_active_session(): void
    {
        $url = '/api/v1/me/presence?ids=0';
        $this->getJson($url)->assertUnauthorized();
        $this->actingAs(User::factory()->create(['status' => 'locked']))->getJson($url)->assertForbidden();
    }

    public function test_heartbeat_only_marks_the_authenticated_user(): void
    {
        $viewer = User::factory()->create()->refresh();
        $other = User::factory()->create()->refresh();
        $redis = \Mockery::mock();
        \Illuminate\Support\Facades\Redis::shouldReceive('connection')->once()->with('cache')->andReturn($redis);
        $redis->shouldReceive('setex')->once()->with("presence:$viewer->id", 55, '1')->andReturn(true);
        $this->actingAs($viewer)->getJson('/api/v1/me/presence?ids='.$other->id,
            ['X-Presence-Heartbeat' => '1'])->assertOk()->assertExactJson([]);
    }

    public function test_self_alias_and_peer_can_see_a_recent_heartbeat_after_a_cache_miss(): void
    {
        $user = User::factory()->create()->refresh();
        $peer = User::factory()->create()->refresh();
        $redis = \Mockery::mock();
        \Illuminate\Support\Facades\Redis::shouldReceive('connection')->once()->with('cache')->andReturn($redis);
        $redis->shouldReceive('setex')->once()->with("presence:$user->id", 55, '1')->andReturn(true);
        $url = "/api/v1/me/presence?ids=0,$user->id";
        $this->actingAs($user)->getJson($url, ['X-Presence-Heartbeat' => '1'])
            ->assertHeader('X-Presence-Heartbeat', 'accepted')->assertExactJson([0, $user->id]);
        $this->actingAs($peer)->getJson($url)->assertExactJson([$user->id]);
        $this->travel(56)->seconds();
        $this->getJson($url)->assertExactJson([]);
    }

    public function test_fallback_expires_and_never_marks_another_viewer_online(): void
    {
        \Illuminate\Support\Facades\Redis::shouldReceive('connection')->once()->andThrow(new \RuntimeException());
        $user = User::factory()->create()->refresh();
        $this->actingAs($user)->getJson('/api/v1/me/presence?ids=0,9999999',
            ['X-Presence-Heartbeat' => '1'])->assertOk()->assertExactJson([0]);
        $this->travel(56)->seconds();
        $this->getJson('/api/v1/me/presence?ids=0')->assertOk()->assertExactJson([]);
    }

    public function test_presence_is_private_and_bounded(): void
    {
        $this->actingAs(User::factory()->create()->refresh());
        $url = '/api/v1/me/presence?ids=';
        $this->getJson($url.'0,1')->assertOk()->assertExactJson([])->assertHeader('Cache-Control', 'no-store, private');
        foreach (['-1', '1,,3', 'abc', str_repeat('1,', 100).'1'] as $ids) {
            $this->getJson($url.$ids)->assertUnprocessable();
        }
    }
}
