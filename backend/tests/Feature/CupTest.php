<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CupTest extends TestCase
{
    use DatabaseTransactions;

    public function test_match_progression_and_single_payment(): void
    {
        $this->travelTo(now()->startOfMinute());
        $admin=User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin,['assigned_at'=>now()]);
        $url='/api/v1/admin/competitions';
        $input=['format'=>'cup','title'=>'Cup','rules_text'=>'Test rules','start_at'=>now('Asia/Ho_Chi_Minh')->addMinute()->format('Y-m-d\TH:i'),
            'cup_minutes'=>5,'cup_sch'=>15,'cup_beans'=>30,'season'=>'1','trophy'=>3,'cup_rules'=>'Test'];
        $id=$this->actingAs($admin)->postJson($url,$input)->assertOk()->json('id');
        $this->assertDatabaseHas('competitions',['id'=>$id,'end_at'=>now()->addMinutes(6)]);
        $q=['type'=>'text','text'=>'Q','answer'=>'secret','seconds'=>15,'points'=>5];
        $this->postJson("$url/$id/questions",['questions'=>[$q+['stage'=>1]]])->assertOk();
        $this->postJson("$url/$id",['status'=>'open'])->assertUnprocessable();
        $this->postJson("$url/$id/questions",['questions'=>[$q+['stage'=>2],$q+['stage'=>3]]])->assertOk();
        $this->postJson("$url/$id",['status'=>'open'])->assertOk();
        $api="/api/v1/cups/$id";
        $users=User::factory()->count(4)->create()->each->refresh();
        $this->actingAs($users[0])->postJson($api,['action'=>'join'])->assertOk()->assertJsonPath('race.rules_text','Test rules')->assertJsonCount(0,'stages');
        $this->travel(60)->seconds();
        foreach ($users as $user) {
            $this->actingAs($user)->postJson($api,['action'=>'join'])->assertOk();
        }
        foreach ([1,2,3] as $stage) {
            if ($stage>1) {
                foreach ($users as $user) {
                    $this->actingAs($user)->getJson($api)->assertJsonCount($stage-1,'stages')->assertJsonMissingPath('room');
                    $this->postJson($api,['action'=>'join','stage'=>$stage])->assertOk();
                }
            }
            $this->travel(3)->seconds();
            foreach ($users as $i=>$user) {
                $this->travel(1)->seconds();
                $qid=$this->actingAs($user)->getJson($api)->assertOk()->assertDontSee('secret')
                    ->assertJsonCount($stage,'stages')->json('question.id');
                $reply=['action'=>'answer','question_id'=>$qid,'value'=>'secret'];
                $this->postJson($api,$reply)->assertOk()->assertJsonMissingPath('question');
                if ($i===0) {
                    $this->postJson($api,$reply)->assertJsonCount(1,'room.answered');
                }
            }
        }
        $this->getJson($api)->assertJsonPath('winners.0.user_id',$users[0]->id);
        $this->assertSame(3,DB::table('cup_entries')->where(['competition_id'=>$id,'user_id'=>$users[0]->id,'top_one'=>true])->count());
        $this->assertSame(3,DB::table('cup_entries')->where(['competition_id'=>$id,'top_one'=>true])->count());
        // An independent second room wins a second cup in the same season.
        $others=User::factory()->count(4)->create()->each->refresh();
        foreach ($others as $user) {
            $this->actingAs($user)->postJson($api,['action'=>'join'])->assertOk();
        }
        foreach ([1,2,3] as $stage) {
            if ($stage>1) {
                foreach ($others as $user) {
                    $this->actingAs($user)->getJson($api)->assertJsonCount($stage-1,'stages')->assertJsonMissingPath('room');
                    $this->postJson($api,['action'=>'join','stage'=>$stage])->assertOk();
                }
            }
            $this->travel(3)->seconds();
            foreach ($others as $i=>$user) {
                $this->travel(1)->seconds();
                $qid=$this->actingAs($user)->getJson($api)->assertOk()->json('question.id');
                $this->postJson($api,['action'=>'answer','question_id'=>$qid,'value'=>$stage===3 && !$i?'wrong':'secret'])->assertOk();
            }
        }
        $this->getJson($api)->assertJsonPath('winners.0.user_id',$others[1]->id);
        $this->actingAs($others[0])->postJson($api,['action'=>'join'])->assertJsonPath('stages.2.status','lost');
        $this->assertCount(1,\App\Services\CupArena::shelf($others[1]->id));
        $waiting=User::factory()->create()->refresh();
        $this->actingAs($waiting)->postJson($api,['action'=>'join'])->assertJsonPath('queued',1);
        $this->travel(6)->minutes();
        $this->getJson($api)->assertJsonPath('stages.0.status','expired')->assertJsonCount(2,'winners');
        for ($i=0;$i<2;$i++) {
            $this->getJson($api)->assertOk()->assertJsonPath('winners.0.user_id',$users[0]->id);
        }
        $this->assertSame(2,DB::table('point_transactions')->where(['reference_type'=>'cup','reference_id'=>$id,'amount'=>15])->count());
        $this->assertSame(1,DB::table('bean_transactions')->where('event_key',"grant:".$users[0]->id.":cup-$id")->count());
        $this->assertCount(1,\App\Services\CupArena::shelf($users[0]->id));
    }

    public function test_choices_wait_for_all_and_eliminated_players_cannot_join_again(): void
    {
        $this->travelTo(now()->startOfMinute());
        $admin=User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin,['assigned_at'=>now()]);
        $url='/api/v1/admin/competitions';
        $input=['format'=>'cup','title'=>'Cup ABCD','max_participants'=>20,'start_at'=>now('Asia/Ho_Chi_Minh')->addMinute()->format('Y-m-d\TH:i'),
            'cup_minutes'=>5,'cup_sch'=>15,'cup_beans'=>30,'season'=>'2','trophy'=>7];
        $id=$this->actingAs($admin)->postJson($url,$input)->assertOk()->json('id');
        $input['cup_minutes']=7;
        $this->postJson("$url/$id/settings",$input)->assertOk();
        $this->assertDatabaseHas('competitions',['id'=>$id,'end_at'=>now()->addMinutes(8)]);
        $q=['type'=>'choice','text'=>'Q','options'=>['Red','Green','Blue','Yellow'],'answer'=>'Green','seconds'=>12,'points'=>5];
        $this->postJson("$url/$id/questions",['questions'=>[$q+['stage'=>1],$q+['stage'=>1],$q+['stage'=>2],$q+['stage'=>3]]])->assertOk();
        $this->postJson("$url/$id",['status'=>'open'])->assertOk();
        $api="/api/v1/cups/$id";
        $users=User::factory()->count(4)->create()->each->refresh();
        $this->travel(60)->seconds();
        foreach ($users as $user) {
            $this->actingAs($user)->postJson($api,['action'=>'join'])->assertJsonMissingPath('question');
        }
        $this->travel(4)->seconds();
        $first=$this->getJson($api)->assertJsonCount(4,'question.options')->assertDontSee('is_correct')->json('question');
        $this->actingAs($admin)->postJson("$url/$id/settings",[
            'cup_minutes'=>20, 'room_size_1'=>2, 'room_size_2'=>3, 'room_size_3'=>2,
        ])->assertOk();
        $this->getJson("$url/$id")->assertJsonPath('contest.cup_started',true);
        $this->assertDatabaseHas('competitions',['id'=>$id,'end_at'=>now()->startOfMinute()->addMinutes(20)]);
        $this->postJson("$url/$id/settings",['room_size_1'=>100001])->assertUnprocessable();
        $this->actingAs($users[0])->postJson("$url/$id/settings",['cup_minutes'=>30])->assertForbidden();
        $this->getJson($api)->assertJsonCount(4,'room.members')->assertJsonPath('race.room_size_1',2)
            ->assertJsonPath('race.room_size_2',3)->assertJsonPath('race.room_size_3',2);
        $pair=User::factory()->count(2)->create()->each->refresh();
        $this->actingAs($pair[0])->postJson($api,['action'=>'join'])->assertJsonPath('queued',1);
        $this->actingAs($pair[1])->postJson($api,['action'=>'join'])->assertJsonCount(2,'room.members');
        // An admin changes the live bank; the active room retains its original two questions.
        $this->actingAs($admin)->deleteJson("$url/$id/questions/".$first['id'])->assertOk();
        $remaining=$this->getJson("$url/$id")->assertJsonCount(3,'questions')->json('questions.0.id');
        $this->postJson("$url/$id/questions",['stage'=>1,'edit'=>$remaining,'questions'=>[['text'=>'Updated']+$q]])->assertOk();
        $this->getJson("$url/$id")->assertJsonPath('questions.0.question_text','Updated');
        $this->actingAs($users[0])->getJson($api)->assertJsonPath('question.id',$first['id'])->assertJsonPath('room.total',2);
        foreach ($users as $i=>$user) {
            $reply=['action'=>'answer','question_id'=>$first['id'],'value'=>(string)$first['options'][$i===0?1:0]['id']];
            $this->actingAs($user)->postJson($api,$reply)->assertJsonPath('room.number',$i===3?2:1)->assertJsonMissingPath('question');
        }
        $this->travel(2)->seconds();
        $this->getJson($api)->assertJsonMissingPath('question');
        $this->getJson("$api/rounds/1")->assertNotFound();
        $this->travel(1)->seconds();
        $this->getJson($api)->assertJsonPath('room.number',2)->assertJsonCount(4,'question.options');
        $this->travel(13)->seconds();
        $this->getJson($api)->assertJsonPath('stages.0.status','lost');
        $this->getJson("$api/rounds/1")->assertOk()->assertJsonCount(4,'rows')
            ->assertJsonPath('rows.0.id',$users[0]->id)->assertJsonPath('me',$users[3]->id);
        $this->actingAs($admin)->getJson("$api/rounds/1")->assertNotFound();
        $this->actingAs($users[3]);
        $this->postJson($api,['action'=>'join'])->assertJsonCount(1,'stages')->assertJsonPath('stages.0.status','lost');
        $this->actingAs($users[0])->getJson($api)->assertJsonCount(1,'stages')->assertJsonPath('stages.0.status','passed');
        $this->postJson($api,['action'=>'join','stage'=>3])->assertJsonCount(1,'stages');
        $this->postJson($api,['action'=>'join','stage'=>2])->assertJsonPath('queued',1);
        $this->postJson($api,['action'=>'cancel','stage'=>2])->assertJsonCount(1,'stages')->assertJsonMissingPath('queued');
        $this->getJson("$api/rounds/1")->assertOk();
        $this->postJson($api,['action'=>'join','stage'=>2])->assertJsonPath('queued',1);
    }

    public function test_stage_sizes_and_batch_order(): void
    {
        $this->travelTo(now()->startOfMinute());
        $admin=User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin,['assigned_at'=>now()]);
        $url='/api/v1/admin/competitions';
        $input=['format'=>'cup','title'=>'Custom rooms','max_participants'=>12,'start_at'=>now('Asia/Ho_Chi_Minh')->addMinute()->format('Y-m-d\TH:i'),
            'cup_minutes'=>8,'cup_sch'=>0,'cup_beans'=>0,'season'=>'3','trophy'=>4,'room_size_1'=>4,'room_size_2'=>3,'room_size_3'=>2];
        $this->actingAs($admin)->postJson($url,['room_size_1'=>1]+$input)->assertUnprocessable();
        $this->postJson($url,['room_size_2'=>100001]+$input)->assertUnprocessable();
        $id=$this->postJson($url,$input)->assertOk()->json('id');
        $q=['type'=>'text','text'=>'Q','answer'=>'ok','seconds'=>30,'points'=>1];
        foreach ([2,1,3] as $stage) {
            $this->postJson("$url/$id/questions",['stage'=>$stage,'questions'=>[$q,$q]])->assertOk();
        }
        $details=$this->getJson("$url/$id")->json('questions');
        $this->assertSame([1,2,1,2,1,2],array_column($details,'sort_order'));
        $this->postJson("$url/$id",['status'=>'open'])->assertOk();
        $this->travel(60)->seconds();
        $api="/api/v1/cups/$id";
        $users=User::factory()->count(4)->create()->each->refresh();
        foreach ($users as $user) {
            $this->actingAs($user)->postJson($api,['action'=>'join'])->assertOk();
        }
        foreach ([1=>4,2=>3,3=>2] as $stage=>$size) {
            if ($stage>1) {
                foreach ($users->take($size) as $user) {
                    $this->actingAs($user)->postJson($api,['action'=>'join','stage'=>$stage])->assertOk();
                }
            }
            $this->actingAs($users[0])->getJson($api)->assertJsonCount($size,'room.members');
            $this->travel(3)->seconds();
            foreach ([1,2] as $number) {
                foreach ($users->take($size) as $i=>$user) {
                    $this->travel(1)->seconds();
                    $qid=$this->actingAs($user)->getJson($api)->assertJsonCount($size,'room.members')
                        ->assertJsonPath('room.number',$number)->assertJsonCount($stage,'stages')->json('question.id');
                    $this->postJson($api,['action'=>'answer','question_id'=>$qid,'value'=>$i===$size-1?'wrong':'ok'])->assertOk();
                }
                $this->travel(3)->seconds();
            }
        }
        $this->assertCount(1,\App\Services\CupArena::shelf($users[0]->id));
    }

    public function test_open_after_start_until_scheduled_end(): void
    {
        $this->travelTo(now('UTC')->startOfMinute());
        $admin = User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin,['assigned_at'=>now()]);
        $url = '/api/v1/admin/competitions';
        $input = ['format'=>'cup','title'=>'Late opening','max_participants'=>12,
            'start_at'=>now('Asia/Ho_Chi_Minh')->subMinutes(10)->format('Y-m-d\TH:i'),
            'cup_minutes'=>119,'cup_sch'=>0,'cup_beans'=>0,'season'=>'1','trophy'=>1];
        $id = $this->actingAs($admin)->postJson($url,$input)->assertOk()->json('id');
        $q = ['type'=>'text','text'=>'Q','answer'=>'ok','seconds'=>15,'points'=>1];
        foreach ([1,2,3] as $stage) {
            $this->postJson("$url/$id/questions",['stage'=>$stage,'questions'=>[$q,$q]])->assertOk();
            if ($stage === 2) {
                $this->postJson("$url/$id",['status'=>'open'])->assertUnprocessable()->assertJsonValidationErrors('questions');
            }
        }
        $clock = now();
        $this->travel(109)->minutes();
        $this->postJson("$url/$id",['status'=>'open'])->assertUnprocessable()->assertJsonValidationErrors('start_at');
        $this->travelTo($clock);
        $this->postJson("$url/$id",['status'=>'open'])->assertOk();
        $this->assertDatabaseHas('competitions',['id'=>$id,'status'=>'open','end_at'=>now()->addMinutes(109)]);
        $this->postJson("$url/$id/settings",['cup_minutes'=>10])->assertUnprocessable();
        $this->postJson("$url/$id/settings",['cup_minutes'=>15])->assertOk();
        $this->assertDatabaseHas('competitions',['id'=>$id,'end_at'=>now()->addMinutes(5)]);

        $this->postJson("/api/v1/cups/$id",['action'=>'join'])->assertJsonPath('queued',1)->assertJsonPath('lobby.0.username',$admin->username)->assertJsonStructure(['lobby'=>[['avatar']]]);
    }
}
