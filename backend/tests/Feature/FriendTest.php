<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class FriendTest extends TestCase
{
    use DatabaseTransactions;

    public function test_friendship_permissions_counts_and_bell(): void
    {
        [$a,$b,$c] = User::factory()->count(3)->create()->map->refresh();
        $base = '/api/v1/me/friends/';
        $to = $base.$b->id;
        $from = $base.$a->id;
        $bell = '/api/v1/me/inbox';
        $this->postJson($to,['action'=>'request'])->assertUnauthorized();
        $this->actingAs($a)->postJson($from,['action'=>'request'])->assertUnprocessable();
        $this->postJson($to,['action'=>'request'])->assertOk();
        $this->postJson($to,['action'=>'accept'])->assertForbidden();
        $this->getJson($to.'?tab=received')->assertForbidden();
        $this->getJson('/api/v1/profiles/'.$b->id)->assertJsonPath('friends.state','sent');
        $this->getJson($from.'?tab=sent')->assertJsonPath('data.0.id',$b->id);
        $this->actingAs($b)->getJson($bell)->assertJsonPath('notifications.0.kind','friend_request')
            ->assertJsonPath('notifications.0.friend_id',$a->id);
        $this->postJson($from,['action'=>'request'])->assertUnprocessable();
        $this->postJson($from,['action'=>'cancel'])->assertForbidden();
        $this->getJson('/api/v1/me')->assertJsonPath('friends.incoming',1)->assertJsonPath('friends.total',0);
        $this->postJson($from,['action'=>'accept'])->assertOk();
        $this->getJson($bell)->assertJsonCount(0,'notifications');
        $this->getJson($to.'?tab=friends')->assertJsonPath('data.0.id',$a->id);
        $this->actingAs($a)->getJson($bell)->assertJsonPath('notifications.0.kind','friend_accept');
        $this->getJson('/api/v1/profiles/'.$b->id)->assertJsonPath('friends.total',1)->assertJsonPath('friends.state','friends');
        $this->actingAs($c)->postJson($to,['action'=>'remove'])->assertUnprocessable();
        $this->actingAs($a)->postJson($to,['action'=>'remove'])->assertOk();
        $this->getJson($from.'?tab=friends')->assertJsonCount(0,'data');
        $this->postJson($to,['action'=>'request'])->assertOk();
        $this->postJson($to,['action'=>'cancel'])->assertOk();
        $this->postJson($to,['action'=>'request'])->assertOk();
        $this->actingAs($b)->postJson($from,['action'=>'decline'])->assertOk();
        $this->putJson('/api/v1/me/chats/'.$a->id.'/block')->assertOk();
        $this->actingAs($a)->postJson($to,['action'=>'request'])->assertUnprocessable();
        $this->assertDatabaseCount('friendships',0);
    }
}
