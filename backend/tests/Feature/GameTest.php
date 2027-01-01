<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class GameTest extends TestCase
{
    use DatabaseTransactions;

    public function test_time_controls(): void
    {
        [$a,$b] = User::factory()->count(2)->create()->map->refresh();
        $base = '/api/v1/me/';
        $this->freezeTime();
        $send = $base.'messages/to/'.$b->id;
        $this->actingAs($a)->postJson($send,['game'=>'chess','minutes'=>0])->assertUnprocessable();
        $id = $this->postJson($send,['game'=>'chess','minutes'=>5])->assertCreated()->json('game_id');
        $url = $base.'games/'.$id;
        $this->travel(350)->seconds();
        $this->postJson($base.'room-presence/board/'.$id,['tab'=>(string)\Illuminate\Support\Str::uuid(),'leave'=>false])
            ->assertJsonPath('active',true);
        $this->actingAs($b)->postJson($url,['action'=>'accept'])->assertJsonPath('host_ms',300000);
        $this->travel(15)->seconds();
        $this->actingAs($a)->postJson($url,['action'=>'move','move'=>'e2e4','ply'=>0])
            ->assertJsonPath('host_ms',285000)->assertJsonPath('guest_ms',300000);
        $this->travel(12)->seconds();
        $this->actingAs($b)->postJson($url,['action'=>'move','move'=>'e7e5','ply'=>1])
            ->assertJsonPath('guest_ms',288000)->assertJsonPath('host_ms',285000);
        $this->travel(285)->seconds();
        $this->actingAs($a)->postJson($url,['action'=>'move','move'=>'g1f3','ply'=>2])
            ->assertJsonPath('timed_out',true)->assertJsonPath('winner_id',$b->id)->assertJsonCount(2,'moves');
        $this->getJson($url)->assertJsonPath('guest_score',1)->assertJsonPath('host_ms',0);
        $this->postJson($url,['action'=>'ready'])->assertOk();
        $this->actingAs($b)->postJson($url,['action'=>'ready'])->assertJsonPath('host_ms',300000)
            ->assertJsonPath('guest_ms',300000)->assertJsonPath('timed_out',false)->assertJsonPath('host_score',1);

        $pool = $base.'game-queue';
        $this->postJson($pool,['kind'=>'caro','minutes'=>10])->assertJsonPath('game_id',null);
        $this->actingAs($a)->postJson($pool,['kind'=>'caro','minutes'=>5])->assertJsonPath('game_id',null);
        $id = $this->postJson($pool,['kind'=>'caro','minutes'=>10])->assertOk()->json('game_id');
        $this->assertNotNull($id);
        // Both players keep their tabs open until the clock expires.
        foreach (range(1,6) as $tick) {
            foreach ([$a,$b] as $player) {
                \App\Services\RoomPresence::sync('board',$id,$player->id,'tab');
            }
            $this->travel(100)->seconds();
        }
        $this->travel(1)->seconds();
        $this->getJson($base.'games/'.$id)->assertJsonPath('winner_id',$a->id)->assertJsonPath('timed_out',true);
    }

    public function test_queue_and_cleanup(): void
    {
        [$a,$b,$c] = User::factory()->count(3)->create()->map->refresh();
        $path = '/api/v1/me/game-queue';
        $caro = ['kind'=>'caro'];
        $this->actingAs($a)->postJson($path,$caro)->assertJsonPath('game_id',null);
        $this->actingAs($b)->postJson($path,['kind'=>'chess'])->assertJsonPath('game_id',null);
        $this->postJson($path,['kind'=>'chess','cancel'=>true])->assertOk();
        $this->assertDatabaseMissing('board_queue',['user_id'=>$b->id]);
        $this->actingAs($c)->putJson('/api/v1/me/chats/'.$a->id.'/block')->assertOk();
        $this->postJson($path,$caro)->assertJsonPath('game_id',null);
        $this->postJson($path,$caro+['cancel'=>true])->assertOk();
        $id = $this->actingAs($b)->postJson($path,$caro)->assertOk()->json('game_id');
        $this->assertNotNull($id);
        $this->actingAs($a)->postJson($path,$caro)->assertJsonPath('game_id',$id);
        $url = '/api/v1/me/games/'.$id;
        $this->postJson($url.'/comments',['content'=>'Hi'])->assertCreated();
        $this->postJson($url,['action'=>'resign'])->assertOk();
        $this->postJson($url,['action'=>'finish'])->assertJsonPath('closed',true);
        $this->assertDatabaseMissing('board_games',['id'=>$id]);
        $this->assertDatabaseMissing('game_comments',['game_id'=>$id]);
        $this->postJson($path,$caro)->assertOk();
        $this->travel(10)->seconds();
        \App\Services\BoardPool::prune();
        $this->assertDatabaseMissing('board_queue',['user_id'=>$a->id]);
    }

    public function test_private_games(): void
    {
        [$a,$b,$other] = User::factory()->count(3)->create()->map(fn ($u) => $u->refresh())->all();
        $base = '/api/v1/me/';
        $send = $base.'messages/to/'.$b->id;
        $invite = ['game'=>'chess','friend_invite'=>true];
        $this->actingAs($a)->postJson($send,$invite)->assertUnprocessable();
        $this->postJson($base.'friends/'.$b->id,['action'=>'request'])->assertOk();
        $this->actingAs($b)->postJson($base.'friends/'.$a->id,['action'=>'accept'])->assertOk();
        $invited = $this->actingAs($a)->postJson($send,$invite)->assertCreated()->json('game_id');
        $this->postJson($base.'games/'.$invited,['action'=>'cancel'])->assertOk();
        $this->postJson($base.'friends/'.$b->id,['action'=>'remove'])->assertOk();
        $this->postJson($send,$invite)->assertUnprocessable();
        foreach (['chess'=>['f2f3','e7e5','g2g4','d8h4'], 'caro'=>['0','15','1','16','2','17','3','18','4']] as $kind=>$moves) {
            $id = $this->actingAs($a)->postJson($send,['game'=>$kind])->assertCreated()->json('game_id');
            $url = $base.'games/'.$id;
            $this->postJson($send,['game'=>$kind])->assertUnprocessable();
            $this->getJson($base.'chats/'.$b->id)->assertJsonFragment(['game_id'=>$id]);
            $this->postJson($url,['action'=>'accept'])->assertForbidden();
            $this->actingAs($other)->getJson($url)->assertNotFound();
            $this->postJson($url,['action'=>'accept'])->assertNotFound();
            $chat = $url.'/comments';
            $this->postJson($chat,['content'=>'test'])->assertNotFound();
            $this->actingAs($b)->postJson($chat,['content'=>'test'])->assertUnprocessable();
            $this->actingAs($b)->postJson($url,['action'=>'accept'])->assertOk()->assertJsonPath('status','playing');
            $this->postJson($chat,['content'=>'Chào bạn'])->assertCreated();
            $this->getJson($url.'?known=playing-0-0')->assertJsonPath('comments.0.content','Chào bạn');
            $this->postJson($url,['action'=>'move','move'=>$moves[0],'ply'=>0])->assertUnprocessable();
            $this->actingAs($a)->postJson($url,['action'=>'move','move'=>$kind==='chess'?'e2e6':'225','ply'=>0])->assertUnprocessable();
            foreach ($moves as $i=>$move) {
                $result = $this->actingAs($i%2?$b:$a)->postJson($url,compact('move')+['action'=>'move','ply'=>$i])->assertOk();
            }
            $this->postJson($chat,['content'=>'test'])->assertUnprocessable();
            $result->assertJsonPath('status','won')->assertJsonPath('winner_id',$kind==='chess'?$b->id:$a->id);
            $this->postJson($url,['action'=>'resign'])->assertUnprocessable();
            $this->actingAs($a)->postJson($url,['action'=>'ready'])->assertJsonPath('ready_by',$a->id);
            $this->travel(16)->seconds();
            $this->postJson($url,['action'=>'ready'])->assertJsonPath('ready_by',$a->id);
            $this->actingAs($b)->postJson($url,['action'=>'ready'])->assertOk()
                ->assertJsonPath('round_no',2)->assertJsonPath('host_score',$kind==='chess'?1:0)
                ->assertJsonPath('guest_score',$kind==='chess'?0:1)
                ->assertJsonPath('status','playing')->assertJsonPath('host_id',$b->id)
                ->assertJsonCount(0,'moves')->assertJsonCount(0,'comments');
            $this->assertDatabaseMissing('game_comments',['game_id'=>$id]);
            $this->postJson($url,['action'=>'resign','round'=>1])->assertUnprocessable();
            $this->postJson($url,['action'=>'resign','round'=>2])->assertOk()
                ->assertJsonPath('guest_score',$kind==='chess'?1:2);
            $this->travel(16)->seconds();
            $this->getJson($url)->assertJsonPath('closed',true);
            $this->assertDatabaseMissing('board_games',['id'=>$id]);
            $this->travelBack();
        }
        $id = $this->actingAs($a)->postJson($send,['game'=>'caro'])->assertCreated()->json('game_id');
        $this->actingAs($b)->postJson($base.'games/'.$id,['action'=>'decline'])->assertJsonPath('status','declined');
        $this->putJson($base.'chats/'.$a->id.'/block')->assertOk();
        $this->actingAs($a)->postJson($send,['game'=>'chess'])->assertForbidden();
    }
}
