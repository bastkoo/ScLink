<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class ConnectionTest extends TestCase
{
    use DatabaseTransactions;

    private array $tickets = [];

    private function sync(User $user, string $action = 'join', ?string $room = null)
    {
        $ticket = $this->tickets[$user->id] ??= (string) Str::uuid();

        return $this->actingAs($user)->postJson('/api/v1/me/connections', compact('ticket', 'action', 'room'))
            ->assertOk()->assertJsonPath('username', $user->username)->assertJsonMissingPath('user_id')->assertJsonMissingPath('peer')->json('room');
    }

    public function test_block_applies_in_both_directions_and_matching(): void
    {
        $a = User::factory()->create()->refresh();
        $b = User::factory()->create()->refresh();
        $path = '/api/v1/me/chats/'.$b->id;
        $this->actingAs($a)->putJson($path.'/block')->assertOk();
        $this->getJson($path)->assertJsonPath('peer.blocked', true);
        $this->postJson("/api/v1/me/messages/to/$b->id", ['content' => 'hello'])->assertForbidden();
        $this->actingAs($b)->postJson("/api/v1/me/messages/to/$a->id", ['content' => 'hello'])->assertForbidden();
        $this->assertNull($this->sync($a));
        $this->assertNull($this->sync($b));
        $this->actingAs($a)->deleteJson($path.'/block')->assertOk();
        $this->postJson("/api/v1/me/messages/to/$b->id", ['content' => 'hello'])->assertCreated();
        $room = $this->sync($a, 'pulse');
        $this->assertNotNull($room);
        $this->assertSame($room, $this->sync($b, 'pulse'));
        $this->actingAs($a)->putJson($path.'/block')->assertOk();
        $this->assertNull($this->sync($b, 'pulse'));
    }

    public function test_skip_prevents_rematch_for_five_new_partners(): void
    {
        $a = User::factory()->create()->refresh();
        $b = User::factory()->create()->refresh();
        $this->assertNull($this->sync($a));
        $room = $this->sync($b);
        $this->assertNotNull($room);
        $this->assertNull($this->sync($a, 'skip', $room));
        $this->assertNull($this->sync($b, 'pulse'));
        $this->sync($b, 'leave');
        $this->sync($a, 'leave');
        $this->assertNull($this->sync($a));
        for ($i = 1; $i <= 5; $i++) {
            $this->assertNull($this->sync($b));
            $this->sync($b, 'leave');
            $new = User::factory()->create()->refresh();
            $next = $this->sync($new);
            $this->assertNotNull($next);
            $this->assertNotSame($room, $next);
            $this->assertSame($next, $this->sync($a, 'pulse'));
            $this->sync($a, 'skip', $next);
            $this->sync($new, 'leave');
        }
        $this->assertNotNull($this->sync($b));
    }

    public function test_daily_connection_counts_distinct_paired_people_only(): void
    {
        $mission = DB::table('missions')->insertGetId([
            'title' => 'Meet two friends', 'mission_type' => 'daily', 'action_type' => 'connect_friend', 'target_count' => 2,
        ]);
        $a = User::factory()->create()->refresh();
        $b = User::factory()->create()->refresh();
        $c = User::factory()->create()->refresh();
        $this->sync($a);
        $first = $this->sync($b);
        $this->assertDatabaseMissing('user_missions', ['mission_id' => $mission, 'user_id' => $a->id]);
        $this->sync($a, 'paired', $first);
        $this->sync($b, 'paired', $first);
        $this->sync($b, 'leave');
        $again = $this->sync($b);
        $this->sync($a, 'paired', $again);
        foreach ([$a, $b] as $user) {
            $this->assertDatabaseHas('user_missions', ['mission_id' => $mission, 'user_id' => $user->id, 'progress' => 1]);
        }
        $this->sync($b, 'leave');
        $next = $this->sync($c);
        $this->sync($c, 'paired', $next);
        $this->assertDatabaseHas('user_missions', ['mission_id' => $mission, 'user_id' => $a->id, 'progress' => 2, 'status' => 'completed']);
    }

    public function test_stale_ticket_and_duplicate_tab(): void
    {
        $a = User::factory()->create()->refresh();
        $this->sync($a);
        $this->postJson('/api/v1/me/connections', ['ticket' => (string) Str::uuid(), 'action' => 'join'])->assertConflict();
        $this->travel(23)->seconds();
        $this->artisan('connections:prune')->assertSuccessful();
        $this->assertDatabaseMissing('connection_queue', ['user_id' => $a->id]);
        $b = User::factory()->create()->refresh();
        $this->assertNull($this->sync($b));
    }
}
