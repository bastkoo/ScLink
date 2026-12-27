<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\WolfGame;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class WolfTest extends TestCase
{
    use DatabaseTransactions;

    public function test_extra_powers_and_cleanup(): void
    {
        $g=new WolfGame(['phase'=>'night','roles'=>[1=>'wolf',2=>'knight',3=>'oracle',4=>'medic',5=>'witch',6=>'watcher',7=>'scout'],
            'until'=>1,'chat'=>['wolves'=>[[1,'secret']]]]);
        foreach ([1=>['bite',2],3=>['oracle',1],4=>['medic',7],6=>['watcher',2],7=>['scout',3]] as $id=>[$action,$target]) {
            $g->act($id,$action,$target,0,0);
        }
        $g->advance();
        $this->assertSame('role:wolf',$g->s['private'][3][0][0]);
        $this->assertSame('visited',$g->s['private'][6][0][0]);
        $this->assertSame('gifted',$g->s['private'][7][0][0]);
        $g->act(5,'poison',7,0,1);
        $g->s['until']=1;
        $g->advance();
        $this->assertSame([2,1],$g->s['dead']);
        $this->assertSame('end',$g->s['phase']);
        $this->assertSame([],$g->s['private']);
        $this->assertSame([],$g->s['chat']);
        $g=new WolfGame(['phase'=>'vote','roles'=>[1=>'wolf',2=>'mayor',3=>'seer'],'until'=>1]);
        $g->act(2,'vote',1,0,0);
        $g->act(1,'vote',2,0,0);
        $g->advance();
        $this->assertSame('village',$g->s['winner']);
    }

    public function test_witch_cannot_heal_self(): void
    {
        $game=new WolfGame(['phase'=>'witch','roles'=>[1=>'witch',2=>'wolf',3=>'guard',4=>'seer'],'bite'=>1]);
        $this->assertArrayNotHasKey('heal',$game->choices(1));
        $this->assertNull($game->view(1,[])['victim']);
        $this->expectException(\Illuminate\Validation\ValidationException::class);
        $game->act(1,'heal',1,0,0);
    }

    public function test_observer_grants_and_removal(): void
    {
        [$a,$b,$viewer,$admin,$root]=User::factory()->count(5)->create()->map->refresh();
        $role=fn($name)=>DB::table('roles')->where('name',$name)->value('id');
        foreach (['super_admin'=>$root,'admin'=>$admin] as $name=>$user) {
            $roleId=$role($name)??DB::table('roles')->insertGetId(['name'=>$name]);
            DB::table('user_roles')->insert(['user_id'=>$user->id,'role_id'=>$roleId,'assigned_at'=>now()]);
        }
        $base='/api/v1/me/wolf';
        $id=$this->actingAs($a)->postJson($base,['action'=>'create'])->json('id');
        $url="$base/$id";
        $this->actingAs($b)->postJson($url,['action'=>'join'])->assertOk();
        $kick=['action'=>'kick','target'=>$a->id,'serial'=>0];
        $grant=['status'=>'active','roles'=>[$role('wolf_observer')]];
        $account='/api/v1/admin/accounts/'.$viewer->id;
        $this->actingAs($admin)->postJson($account,$grant)->assertForbidden();
        $this->actingAs($viewer)->getJson($url.'?observe=1')->assertForbidden();
        $this->postJson($url,$kick)->assertForbidden();
        $this->actingAs($root)->postJson($account,$grant)->assertOk();
        $this->actingAs($viewer)->getJson($url.'?observe=1')->assertOk()->assertJsonPath('observer',true)
            ->assertJsonPath('voice',false)->assertJsonCount(2,'players');
        $this->assertDatabaseMissing('wolf_seats',['user_id'=>$viewer->id]);
        $this->postJson($url,$kick)->assertOk()->assertJsonPath('host',$b->id)->assertJsonCount(1,'players');
        $this->actingAs($a)->getJson($url.'?watch=1')->assertJsonPath('leftRoom',true);
        $this->postJson($url,['action'=>'join'])->assertUnprocessable();
        $this->actingAs($root)->postJson($account,['status'=>'active','roles'=>[]])->assertOk();
        $this->actingAs($viewer)->getJson($url.'?observe=1')->assertForbidden();
    }

    public function test_midgame_kick(): void
    {
        $game=new WolfGame(['phase'=>'night','roles'=>[1=>'wolf',2=>'seer',3=>'guard',4=>'medium']]);
        $game->act(1,'bite',2,0,0);
        $game->removePlayer(2);
        $this->assertSame([], $game->s['actions']);
        $this->assertSame([3,4],$game->choices(1)['bite']);
        $this->assertSame('night',$game->s['phase']);
        $game->removePlayer(1);
        $this->assertSame('village',$game->s['winner']);
        $this->assertSame('end',$game->s['phase']);
    }

    public function test_private_channels(): void
    {
        $g=new WolfGame(['phase'=>'night','roles'=>[1=>'wolf',2=>'medium',3=>'guard',4=>'wolf',5=>'seer'],'dead'=>[4]]);
        $g->chat(4,'spirit');
        $g->chat(1,'wolf');
        $this->assertSame([[4,'spirit']],$g->view(2,[])['messages']);
        $this->assertSame([[1,'wolf']],$g->view(1,[])['messages']);
        $this->assertSame([],$g->view(3,[])['messages']);
        foreach ([1,2,3,4] as $id) $this->assertSame($id===1,$g->view($id,[])['voice']);
        $g->s['phase']='day';
        $this->assertTrue($g->view(3,[])['voice']);
        $this->assertFalse($g->view(4,[])['voice']);
        $this->assertSame([],$g->view(2,[])['messages']);
    }

    public function test_ready_timeout(): void
    {
        [$a,$b]=User::factory()->count(2)->create()->map->refresh();
        $base='/api/v1/me/wolf';
        $id=$this->actingAs($a)->postJson($base,['action'=>'create'])->json('id');
        $url="$base/$id";
        $this->actingAs($b)->postJson($url,['action'=>'join'])->assertOk();
        $end=function () use ($id,$b) {
            $game=new WolfGame(['phase'=>'end','serial'=>9,'dead'=>[$b->id],'winner'=>'wolf','until'=>now()->getTimestampMs()+30000]);
            DB::table('wolf_rooms')->where('id',$id)->update(['phase'=>'end','state'=>json_encode($game->s)]);
        };
        $end();
        $this->postJson($url,['action'=>'ready','serial'=>9])->assertOk()->assertJsonFragment(['ready'=>true]);
        $this->actingAs($a)->postJson($url,['action'=>'ready','serial'=>9])->assertOk();
        $this->postJson($url,['action'=>'unready','serial'=>9])->assertOk();
        $this->travel(31)->seconds();
        $this->getJson($url.'?watch=1')->assertJsonPath('leftRoom',true);
        $this->actingAs($b)->getJson($url)->assertJsonPath('host',$b->id)->assertJsonPath('phase','lobby')
            ->assertJsonCount(1,'players')->assertJsonPath('players.0.dead',false);
        $end();
        $this->travel(31)->seconds();
        $this->getJson($base)->assertJsonPath('mine',null);
        $this->assertDatabaseMissing('wolf_rooms',['id'=>$id]);
    }

    public function test_club_room(): void
    {
        [$a,$b,$c]=User::factory()->count(3)->create()->map->refresh();
        $club=DB::table('clubs')->insertGetId(['name'=>'team'.$a->id,'description'=>'','approval'=>false]);
        foreach ([$a,$b] as $i=>$p) DB::table('club_members')->insert(['club_id'=>$club,'user_id'=>$p->id,'seat'=>$i+1]);
        $base='/api/v1/me/wolf';
        $id=$this->actingAs($a)->postJson($base,['action'=>'create','club'=>true])->assertCreated()->json('id');
        $this->actingAs($b)->getJson('/api/v1/me/club-chat/'.$club)->assertJsonPath('items.0.wolf_id',$id);
        $this->postJson("$base/$id",['action'=>'join'])->assertOk();
        $this->postJson("$base/$id",['action'=>'chat','serial'=>0,'content'=>'hello'])
            ->assertOk()->assertJsonPath('voice',true)->assertJsonPath('messages.0.1','hello');
        $this->getJson("$base/$id?voice_check=1")->assertOk()->assertJsonPath('voice',true)->assertJsonMissingPath('messages');
        $this->actingAs($c)->getJson("$base/$id?voice_check=1")->assertForbidden();
        $this->actingAs($c)->postJson("$base/$id",['action'=>'join'])->assertForbidden();
        $this->actingAs($a)->postJson("$base/$id",['action'=>'leave'])->assertOk();
        $this->actingAs($b)->getJson("$base/$id")->assertJsonPath('host',$b->id);
    }

    public function test_room(): void
    {
        $u=User::factory()->count(16)->create()->map->refresh();
        $base='/api/v1/me/wolf';
        $id=$this->actingAs($u[0])->postJson($base,['action'=>'create'])->assertCreated()->json('id');
        $url="$base/$id";
        $this->postJson($url,['action'=>'start'])->assertUnprocessable();
        for ($i=1;$i<15;$i++) $this->actingAs($u[$i])->postJson($url,['action'=>'join'])->assertOk();
        $this->postJson($url,['action'=>'start'])->assertForbidden();
        $this->actingAs($u[15])->postJson($url,['action'=>'join'])->assertUnprocessable();
        $this->actingAs($u[0])->postJson($url,['action'=>'start'])->assertJsonPath('phase','reveal');
        $state=json_decode(DB::table('wolf_rooms')->where('id',$id)->value('state'),true);
        $state['roles']=array_combine(array_keys($state['roles']),['wolf','wolf','wolf','seer','guard','witch','hunter','villager','villager','villager','cupid','elder','fool','tracker','medium']);
        DB::table('wolf_rooms')->where('id',$id)->update(['state'=>json_encode($state)]);
        $roles=$state['roles'];
        $seer=User::find(array_search('seer',$roles));
        $wolf=User::find(array_search('wolf',$roles));
        $response=$this->actingAs($seer)->getJson($url)->assertOk();
        $this->assertCount(1,array_filter($response->json('players'),fn($p)=>isset($p['role'])));
        $this->travel(11)->seconds();
        $this->getJson($url)->assertJsonPath('phase','pair');
        $this->travel(20)->seconds();
        $this->getJson($url)->assertJsonPath('phase','night');
        $this->postJson($url,['action'=>'act','type'=>'bite','serial'=>3,'target'=>$wolf->id])->assertUnprocessable();
        $this->postJson($url,['action'=>'act','type'=>'seer','serial'=>3,'target'=>$wolf->id])->assertOk();
        $this->getJson($url.'?voice_check=1')->assertJsonPath('voice',false);
        $this->actingAs($wolf)->getJson($url.'?voice_check=1')->assertJsonPath('channel','wolves')->assertJsonPath('voice',true);
        $this->actingAs($wolf)->postJson($url,['action'=>'chat','content'=>'secret'])->assertOk();
        $this->postJson($url,['action'=>'act','type'=>'bite','serial'=>3,'target'=>$seer->id])->assertOk();
        $this->actingAs($seer)->getJson($url)->assertJsonCount(0,'messages');
        $this->travel(31)->seconds();
        $this->getJson($url)->assertJsonPath('phase','witch')->assertJsonPath('intel.0.0','wolf');
        $this->travel(19)->seconds();
        $this->getJson($url)->assertJsonPath('phase','day')->assertJsonPath('logs.0.lost.0',$seer->id);
        $this->postJson($url,['action'=>'chat','content'=>'hello'])->assertUnprocessable();
        $this->travel(61)->seconds();
        $vote=$this->actingAs($wolf)->getJson($url)->assertJsonPath('phase','vote')->json();
        [$first,$second,$other]=array_slice($vote['choices']['vote'],0,3);
        $ballot=['action'=>'act','type'=>'vote','serial'=>$vote['serial']];
        $count=fn ($r,$id)=>collect($r->json('players'))->firstWhere('id',$id)['votes'];
        $this->postJson($url,$ballot+['target'=>$wolf->id])->assertUnprocessable();
        $this->postJson($url,$ballot+['target'=>$first])->assertOk();
        $r=$this->actingAs(User::find($other))->postJson($url,$ballot+['target'=>$first])->assertOk();
        $this->assertSame(2,$count($r,$first));
        $r=$this->postJson($url,$ballot+['target'=>$second])->assertOk();
        $this->assertSame(1,$count($r,$first));
        $this->assertSame(1,$count($r,$second));
        $this->actingAs($seer)->postJson($url,$ballot+['target'=>$second])->assertUnprocessable();
    }

    public function test_powers(): void
    {
        $g=new WolfGame(['roles'=>array_combine(range(1,15),['wolf','wolf','seer','guard','witch','hunter','villager','villager','villager','villager','cupid','wolf','elder','fool','tracker']),'phase'=>'night','until'=>1]);
        $advance=function () use ($g) {
            $this->travel(61)->seconds();
            $g->advance();
        };
        $act=fn ($who,$type,$to)=>$g->act($who,$type,$to,0,$g->s['serial']);
        $act(1,'bite',7);
        $act(4,'guard',7);
        $act(15,'tracker',1);
        $advance();
        $this->assertNull($g->s['bite']);
        $this->assertSame('active',$g->s['private'][15][0][0]);
        $act(5,'poison',6);
        $advance();
        $this->assertFalse($g->s['poison']);
        $this->assertSame('hunter',$g->s['phase']);
        $act(6,'shoot',2);
        $advance();
        $this->assertContains(2,$g->s['dead']);
        $advance();
        $act(1,'vote',14);
        $advance();
        $this->assertSame(14,$g->s['exposed']);
        $this->assertNotContains(7,$g->choices(4)['guard']);
        $act(1,'bite',13);
        $advance(); $advance();
        $this->assertFalse($g->s['armor']);
        $this->assertNotContains(13,$g->s['dead']);
        $advance();
        $this->assertEmpty($g->choices(14));
        $advance();
        $act(1,'bite',13);
        $advance();
        $act(5,'heal',13);
        $advance();
        $this->assertFalse($g->s['heal']);
        $this->assertNotContains(13,$g->s['dead']);
    }

    public function test_four_player_lobby_and_roles(): void
    {
        $u=User::factory()->count(4)->create()->map->refresh();
        $base='/api/v1/me/wolf';
        $room=$base.'/'.$this->actingAs($u[0])->postJson($base,['action'=>'create'])->json('id');
        foreach ([1,2] as $i) $this->actingAs($u[$i])->postJson($room,['action'=>'join'])->assertOk();
        $this->actingAs($u[0])->postJson($room,['action'=>'start'])->assertUnprocessable();
        $this->actingAs($u[3])->postJson($room,['action'=>'join'])->assertOk();
        $r=$this->actingAs($u[0])->postJson($room,['action'=>'start'])->assertOk()
            ->assertJsonPath('phase','reveal')->assertJsonCount(count(WolfGame::ROLES),'roles')->assertJsonPath('deck.wolf',1);
        $this->assertEquals(4,array_sum($r->json('deck')));
        foreach (range(4,15) as $n) {
            $g=new WolfGame();
            $g->start(range(1,$n));
            $this->assertCount($n,$g->s['roles']);
            $this->assertSame($n>=12?3:($n>=7?2:1),array_count_values($g->s['roles'])['wolf']);
        }
    }

    public function test_ten_players_can_finish(): void
    {
        $game=new WolfGame();
        $game->start(range(1,10));
        $wolves=array_keys($game->s['roles'],'wolf');
        $voter=array_values(array_diff(range(1,10),$wolves))[0];
        foreach ($wolves as $wolf) {
            for ($step=0;$step<6 && $game->s['phase']!=='vote';$step++) {
                $this->travel(61)->seconds();
                $game->advance();
            }
            $this->assertSame('vote',$game->s['phase']);
            $game->act($voter,'vote',$wolf,0,$game->s['serial']);
            $this->travel(26)->seconds();
            $game->advance();
            if (!$game->s['winner']) {
                $this->assertSame('night',$game->s['phase']);
            }
        }
        $this->assertSame('village',$game->s['winner']);
    }
}
