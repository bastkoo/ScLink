<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\RoomPresence;
use App\Services\BoardPool;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class RoomPresenceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_invite_without_visitors(): void
    {
        [$a,$b]=User::factory()->count(2)->create()->map->refresh();
        $id=$this->actingAs($a)->postJson('/api/v1/me/messages/to/'.$b->id,['game'=>'caro'])->assertCreated()->json('game_id');
        $this->travel(590)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseHas('board_games',['id'=>$id]);
        $this->travel(12)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseMissing('board_games',['id'=>$id]);
    }

    public function test_club_invite_ten_minutes_after_last_departure(): void
    {
        $a=User::factory()->create()->refresh();
        $club=DB::table('clubs')->insertGetId(['name'=>'club'.$a->id,'description'=>'','approval'=>false]);
        DB::table('club_members')->insert(['club_id'=>$club,'user_id'=>$a->id,'seat'=>1]);
        $id=$this->actingAs($a)->postJson('/api/v1/me/wolf',['action'=>'create','club'=>true])->json('id');
        RoomPresence::sync('wolf',$id,$a->id,'tab');
        $this->travel(500)->seconds();
        RoomPresence::sync('wolf',$id,$a->id,'tab');
        $this->travel(200)->seconds();
        $this->assertTrue(RoomPresence::sync('wolf',$id,$a->id,'tab',true));
        $this->travel(599)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseHas('wolf_rooms',['id'=>$id]);
        $this->travel(2)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseMissing('wolf_rooms',['id'=>$id]);
    }

    public function test_free_room_tabs_and_host_transfer(): void
    {
        [$a,$b]=User::factory()->count(2)->create()->map->refresh();
        $id=$this->actingAs($a)->postJson('/api/v1/me/wolf',['action'=>'create'])->json('id');
        $this->actingAs($b)->postJson('/api/v1/me/wolf/'.$id,['action'=>'join'])->assertOk();
        RoomPresence::sync('wolf',$id,$a->id,'first');
        RoomPresence::sync('wolf',$id,$a->id,'second');
        RoomPresence::sync('wolf',$id,$b->id,'other');
        RoomPresence::sync('wolf',$id,$a->id,'first',true);
        $this->travel(7)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseHas('wolf_rooms',['id'=>$id,'host_id'=>$a->id]);
        RoomPresence::sync('wolf',$id,$a->id,'second',true);
        $this->travel(7)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseHas('wolf_rooms',['id'=>$id,'host_id'=>$b->id]);
        $this->assertDatabaseMissing('wolf_seats',['user_id'=>$a->id]);
        RoomPresence::sync('wolf',$id,$b->id,'other',true);
        $this->travel(7)->seconds();
        RoomPresence::prune();
        $this->assertDatabaseMissing('wolf_rooms',['id'=>$id]);
    }

    public function test_wolf_reconnect_keeps_role(): void
    {
        [$a,$b,$c,$d]=User::factory()->count(4)->create()->map->refresh();
        $url='/api/v1/me/wolf';
        $id=$this->actingAs($a)->postJson($url,['action'=>'create'])->json('id');
        foreach ([$b,$c,$d] as $other) $this->actingAs($other)->postJson("$url/$id",['action'=>'join'])->assertOk();
        $this->actingAs($a)->postJson("$url/$id",['action'=>'start'])->assertOk();
        $state=DB::table('wolf_rooms')->where('id',$id)->value('state');
        RoomPresence::sync('wolf',$id,$a->id,'first');
        RoomPresence::sync('wolf',$id,$b->id,'second');
        RoomPresence::sync('wolf',$id,$a->id,'first',true);
        $this->travel(8)->seconds();
        RoomPresence::prune();
        $this->assertTrue(RoomPresence::sync('wolf',$id,$a->id,'back'));
        $this->assertSame($state,DB::table('wolf_rooms')->where('id',$id)->value('state'));
        $this->getJson("$url/$id?watch=1")->assertJsonCount(4,'players')->assertJsonPath('phase','reveal');
    }

    public function test_matched_board_departure(): void
    {
        [$a,$b]=User::factory()->count(2)->create()->map->refresh();
        foreach (['caro','chess'] as $kind) {
            BoardPool::find($a->id,$kind,false);
            $id=BoardPool::find($b->id,$kind,false);
            RoomPresence::sync('board',$id,$a->id,'first');
            RoomPresence::sync('board',$id,$b->id,'second');
            RoomPresence::sync('board',$id,$a->id,'first',true);
            $this->travel(7)->seconds();
            RoomPresence::prune();
            $this->assertDatabaseHas('board_games',['id'=>$id,'status'=>'playing','winner_id'=>null,'host_score'=>0,'guest_score'=>0]);
            $this->assertTrue(RoomPresence::sync('board',$id,$a->id,'back'));
            $this->actingAs($a)->getJson('/api/v1/me/games/'.$id)->assertJsonPath('status','playing');
            RoomPresence::sync('board',$id,$a->id,'back',true);
            RoomPresence::sync('board',$id,$b->id,'second',true);
            $this->travel(7)->seconds();
            RoomPresence::prune();
            $this->assertDatabaseMissing('board_games',['id'=>$id]);
        }
    }
}
