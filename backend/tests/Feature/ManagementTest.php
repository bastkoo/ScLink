<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Services\Daily;
use App\Services\FeedImages;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ManagementTest extends TestCase
{
    use DatabaseTransactions;

    public function test_seasonal_effect_is_exclusive_and_admin_only(): void
    {
        $url = '/api/v1/admin/effect';
        $user = User::factory()->create()->refresh();
        $this->actingAs($user)->postJson($url, ['effect' => 'snow'])->assertForbidden();
        $admin = User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin, ['assigned_at'=>now()]);
        $this->actingAs($admin)->postJson($url, ['effect' => 'rain'])->assertUnprocessable();
        foreach (['sakura','apricot','autumn','snow','off'] as $effect) {
            $this->postJson($url, compact('effect'))->assertOk();
            $this->getJson('/api/v1/community')->assertJsonPath('effect', $effect);
            $this->getJson('/api/v1/admin')->assertJsonPath('effect', $effect);
        }
        $this->assertDatabaseCount('seasonal_effect', 1);
    }

    private function root(): User
    {
        $user = User::factory()->create()->refresh();
        Role::firstOrCreate(['name' => 'super_admin'])->users()->attach($user, ['assigned_at' => now()]);

        return $user;
    }

    public function test_confessions_are_private_until_reviewed(): void
    {
        $author = User::factory()->create()->refresh();
        $text = 'test '.bin2hex(random_bytes(6));
        $body = ['content' => $text, 'type' => 'confession'];
        $this->postJson('/api/v1/posts', $body)->assertUnauthorized();
        $this->actingAs($author)->postJson('/api/v1/posts', $body)->assertForbidden();
        $this->postJson('/api/v1/confessions', $body)->assertStatus(202);
        $id = DB::table('posts')->where('content', $text)->value('id');
        $this->getJson("/api/v1/posts?type=confession&post=$id")->assertJsonCount(0, 'items');
        $this->getJson('/api/v1/community')->assertJsonMissing(['content' => $text]);
        $this->getJson('/api/v1/admin')->assertForbidden();
        $url = "/api/v1/admin/reviews/$id";
        $this->postJson($url, ['approve' => true])->assertForbidden();
        $this->actingAs($this->root())->getJson('/api/v1/admin')->assertOk()->assertJsonFragment(['content' => $text]);
        $this->actingAs($author)->postJson('/api/v1/confessions', ['type' => 'confession', 'content' => $text.'2'])->assertStatus(202);
        $other = DB::table('posts')->where('content', $text.'2')->value('id');
        $before = DB::table('posts')->where('post_type', 'confession')->where('status', 'published')->count();
        $previous = $this->getJson('/api/v1/hashtags?tag=confestion')->json('channels.chat') ?? 0;
        $number = 1 + (int) DB::table('posts')->max('confession_number');
        $this->actingAs($this->root())->postJson('/api/v1/admin/reviews', ['ids' => [$id, $other], 'approve' => true])->assertOk()->assertJsonPath('number', $number);
        $this->assertSame($before + 1, DB::table('posts')->where('post_type', 'confession')->where('status', 'published')->count());
        $expected = "CONFESTION #$number\n\n#CFS$id\n$text\n\n#CFS$other\n".$text."2\n\n#confestion";
        $this->getJson('/api/v1/hashtags?tag=confestion')->assertOk()->assertJsonPath('channels.chat', $previous + 1);
        $this->getJson('/api/v1/posts?type=chat&board=1&q=%23confestion')->assertJsonPath('items.0.author', 'SchoLink CONFESSTIONS')
            ->assertJsonPath('items.0.profile_id', null)->assertJsonPath('items.0.content', $expected);
        $this->postJson($url, ['approve' => false])->assertConflict();
        $this->getJson('/api/v1/community')->assertJsonPath('latest.content', $expected)->assertJsonMissingPath('latest.user_id');
        $this->postJson('/api/v1/confessions', ['type' => 'chat', 'content' => $text.'x'])->assertStatus(202);
        $id = DB::table('posts')->where('content', $text.'x')->value('id');
        $this->postJson("/api/v1/admin/reviews/$id", ['approve' => false])->assertOk();
        $this->getJson('/api/v1/community')->assertJsonPath('latest.content', $expected);
    }

    public function test_announcement_archive(): void
    {
        $admin = \App\Models\User::factory()->create()->refresh();
        $base = '/api/v1/admin/announcements';
        $this->actingAs($admin)->getJson($base)->assertForbidden();
        \App\Models\Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin,['assigned_at'=>now()]);
        for ($i=0;$i<11;$i++) {
            $this->postJson($base,['title'=>"Notice $i",'content'=>'Text'])->assertOk();
        }
        $this->getJson('/api/v1/community')->assertJsonCount(5,'announcements');
        $this->getJson('/api/v1/announcements?page=2')->assertJsonPath('data.0.title','Notice 0');
        $id = $this->getJson("$base?page=2")->assertJsonPath('data.0.title','Notice 0')->json('data.0.id');
        $this->putJson("$base/$id",['title'=>'Updated','content'=>'New'])->assertOk();
        $this->getJson("/api/v1/announcements/$id")->assertJsonPath('item.title','Updated');
        $this->deleteJson("$base/$id")->assertOk();
        $this->getJson("/api/v1/announcements/$id")->assertNotFound();
    }

    public function test_delegation_restrictions_and_announcements(): void
    {
        $admin = $this->root();
        $b = User::factory()->create()->refresh();
        $this->actingAs($admin)->postJson("/api/v1/admin/accounts/$admin->id", ['status' => 'locked'])->assertForbidden();
        $name = 'press_'.bin2hex(random_bytes(5));
        $this->postJson('/api/v1/admin/roles', ['name' => $name, 'permissions' => [DB::table('permissions')->where('name', 'announcements.publish')->value('id')]])->assertOk();
        $this->postJson("/api/v1/admin/accounts/$b->id", ['status' => 'active', 'roles' => [Role::whereName($name)->value('id')]])->assertOk();
        $this->actingAs($b)->getJson('/api/v1/admin')->assertOk()->assertJsonMissingPath('accounts');
        $this->postJson('/api/v1/admin/roles', ['name' => 'anything', 'permissions' => []])->assertForbidden();
        $this->postJson('/api/v1/admin/announcements', ['title' => 'Hello', 'content' => $name])->assertOk();
        $this->getJson('/api/v1/community')->assertJsonPath('announcements.0.content', $name);
        $today = now('Asia/Ho_Chi_Minh');
        $notice = ['title' => $name, 'content' => 'News'];
        $this->postJson('/api/v1/admin/announcements', $notice + ['display_until' => $today->copy()->subDay()->toDateString()])->assertUnprocessable();
        $this->postJson('/api/v1/admin/announcements', $notice + ['display_until' => $today->toDateString()])->assertOk();
        $this->getJson('/api/v1/announcements/active')->assertJsonPath('0.title', $name)->assertJsonMissing(['title' => 'Hello', 'display_until' => null]);
        $this->travel(1)->day();
        $this->getJson('/api/v1/announcements/active')->assertJsonMissing(['title' => $name]);
        $this->getJson('/api/v1/community')->assertJsonPath('announcements.0.content', $name);
        $this->travelBack();
        $this->actingAs($admin)->postJson("/api/v1/admin/accounts/$b->id", ['status' => 'locked'])->assertOk();
        $this->actingAs($b->fresh())->getJson('/api/v1/admin')->assertForbidden();
    }

    public function test_admin_account_filters_and_status_totals(): void
    {
        $admin = $this->root();
        $person = User::factory()->create()->refresh();
        $person->profile()->create(['full_name' => 'Học sinh '.bin2hex(random_bytes(4))]);
        $role = Role::firstOrCreate(['name' => 'student']);
        $role->users()->attach($person, ['assigned_at' => now()]);
        $this->actingAs($admin)->postJson("/api/v1/admin/accounts/$person->id", ['status' => 'locked'])->assertOk();
        $url = '/api/v1/admin?q='.urlencode($person->profile->full_name).'&role='.$role->id;
        $this->getJson($url.'&status=locked')->assertOk()->assertJsonPath('accounts.total', 1)
            ->assertJsonPath('accounts.data.0.profile.full_name', $person->profile->full_name)
            ->assertJsonPath('totals.locked', User::where('status', 'locked')->count());
        $this->getJson($url.'&status=active')->assertJsonPath('accounts.total', 0);
    }

    public function test_daily_streak_and_reset(): void
    {
        DB::table('missions')->where('mission_type', 'daily')->update(['is_active' => false]);
        $this->actingAs($this->root())->postJson('/api/v1/admin/missions', ['title' => 'Today', 'action_type' => 'daily_checkin', 'target_count' => 1])->assertOk();
        $user = User::factory()->create()->refresh();
        $this->actingAs($user);
        foreach ([0, 0, 1, 2] as $i => $days) {
            if ($days) {
                $this->travel($days)->days();
            }
            $this->postJson('/api/v1/checkin')->assertOk();
            $this->getJson('/api/v1/community')->assertJsonPath('streak', [1, 1, 2, 1][$i]);
        }
        $this->assertEquals(3, DB::table('streak_logs')->where('user_id', $user->id)->count());
    }

    public function test_streak_requires_every_active_mission_in_either_order(): void
    {
        DB::table('missions')->where('mission_type', 'daily')->update(['is_active' => false]);
        $this->actingAs($this->root());
        foreach (['create_comment' => 5, 'like_post' => 1] as $action => $count) {
            $this->postJson('/api/v1/admin/missions', ['title' => $action, 'target_count' => $count, 'action_type' => $action])->assertOk();
        }
        foreach ([true, false] as $likeFirst) {
            $user = User::factory()->create()->refresh();
            $this->actingAs($user);
            if ($likeFirst) {
                Daily::record($user->id, 'like_post', 9);
            }
            for ($i = 1; $i <= 4; $i++) {
                Daily::record($user->id, 'create_comment', $i);
            }
            Daily::record($user->id, 'create_comment', 4);
            $this->getJson('/api/v1/community')->assertJsonPath('streak', 0);
            Daily::record($user->id, 'create_comment', 5);
            if (! $likeFirst) {
                $this->getJson('/api/v1/community')->assertJsonPath('streak', 0);
                Daily::record($user->id, 'like_post', 9);
            }
            Daily::record($user->id, 'like_post', 10);
            $this->getJson('/api/v1/community')->assertJsonPath('streak', 1);
            $this->assertEquals(1, DB::table('streak_logs')->where('user_id', $user->id)->count());
        }
    }

    public function test_changing_the_required_tasks_rechecks_today(): void
    {
        DB::table('missions')->where('mission_type', 'daily')->update(['is_active' => false]);
        $this->actingAs($this->root());
        $this->postJson('/api/v1/admin/missions', ['title' => 'A', 'action_type' => 'daily_checkin', 'target_count' => 1])->assertOk();
        $this->postJson('/api/v1/checkin')->assertOk();
        $this->getJson('/api/v1/community')->assertJsonPath('streak', 1);
        $this->postJson('/api/v1/admin/missions', ['title' => 'B', 'action_type' => 'create_comment', 'target_count' => 1])->assertOk();
        $this->getJson('/api/v1/community')->assertJsonPath('streak', 0);
        $id = DB::table('missions')->max('id');
        $this->postJson("/api/v1/admin/missions/$id", ['active' => false])->assertOk();
        $this->getJson('/api/v1/community')->assertJsonPath('streak', 1);
    }

    public function test_timed_questions_and_official_lock(): void
    {
        $this->travelTo(now('UTC')->startOfSecond());
        $creator=User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($creator,['assigned_at'=>now()]);
        $id=DB::table('competitions')->insertGetId(['creator_id'=>$creator->id,'title'=>'Timer','duration_minutes'=>5,'max_participants'=>10,'start_at'=>now(),'end_at'=>now()->addHour(),'status'=>'draft']);
        $url="/api/v1/admin/competitions/$id";
        $question=['text'=>'First','answer'=>'Secret','points'=>2,'type'=>'text','seconds'=>15];
        $this->actingAs($creator)->postJson("$url/questions",['questions'=>[$question,array_replace($question,['text'=>'Second'])]])->assertOk();
        $qid=$this->getJson($url)->json('questions.0.id');
        $edit=['edit'=>$qid,'questions'=>[array_replace($question,['seconds'=>10])]];
        $this->postJson("$url/questions",$edit)->assertOk();
        $this->postJson($url,['status'=>'open'])->assertOk();
        $this->getJson("$url?edit=$qid")->assertOk();
        $this->postJson("$url/questions",$edit)->assertOk();
        $this->getJson($url)->assertJsonCount(2,'questions');
        $user=User::factory()->create()->refresh();
        DB::table('competition_registrations')->insert(['competition_id'=>$id,'user_id'=>$user->id,'registered_at'=>now(),'status'=>'registered']);
        $play="/api/v1/competitions/$id/play";
        $this->actingAs($user)->postJson($play,['action'=>'start'])->assertOk()->assertJsonPath('seconds',10)->assertJsonMissing(['text'=>'Second'])->assertDontSee('Secret');
        $this->assertDatabaseHas('competitions', ['id'=>$id, 'end_at'=>now()->addSeconds(25)]);
        $fast=User::factory()->create()->refresh();
        DB::table('competition_registrations')->insert(['competition_id'=>$id,'user_id'=>$fast->id,'registered_at'=>now(),'status'=>'registered']);
        $this->travel(2)->seconds();
        $this->actingAs($fast)->postJson($play,['action'=>'start'])->assertJsonPath('seconds',8);
        $this->postJson($play,['action'=>'answer','question_id'=>$qid,'value'=>'Secret'])->assertJsonPath('waiting',true)->assertJsonMissingPath('question');
        $this->travel(4)->seconds();
        $this->postJson($play,['action'=>'start'])->assertJsonPath('waiting',true)->assertJsonPath('seconds',4);
        $this->getJson("/api/v1/competitions/$id/board")->assertJsonPath('rows.0.seconds',2);
        $this->actingAs($user);
        $this->travel(6)->seconds();
        $late=['action'=>'answer','question_id'=>$qid,'value'=>'Secret'];
        $second=$this->postJson($play,$late)->assertJsonPath('number',2)->assertJsonPath('seconds',13)->assertJsonPath('duration',15)->assertDontSee('Secret');
        $this->postJson($play,$late)->assertJsonPath('number',2);
        $this->postJson($play,['action'=>'answer','question_id'=>$second->json('question.id'),'value'=>'Secret'])->assertJsonPath('score',2);
        $this->actingAs($fast)->postJson($play,['action'=>'answer','question_id'=>$second->json('question.id'),'value'=>'wrong'])->assertJsonPath('score',2);
        $this->travel(15)->seconds();
        $this->getJson("/api/v1/competitions/$id/board")->assertJsonPath('rows.0.user_id',$fast->id)
            ->assertJsonPath('rows.0.seconds',4)->assertJsonPath('rows.1.seconds',12);
    }

    public function test_contest_draft_and_publish(): void
    {
        $payload = ['title' => 'Quiz '.bin2hex(random_bytes(4)), 'max_participants' => 12,
            'start_at' => now('Asia/Ho_Chi_Minh')->addDay()->format('Y-m-d\TH:i'),
            'questions' => [['text' => 'First', 'type' => 'choice', 'options' => ['Right', 'Wrong'], 'points' => 1, 'answer' => 'Right'],
                ['text' => 'Second', 'type' => 'text', 'points' => 2, 'answer' => 'Blue']]];
        $questions = $payload['questions'];
        $this->actingAs($this->root())->postJson('/api/v1/admin/competitions', $payload)->assertUnprocessable();
        unset($payload['questions']);
        $payload['max_participants'] = '12';
        $payload['prizes'] = array_fill(0,3,['sch'=>2,'beans'=>3]);
        $id = $this->post('/api/v1/admin/competitions', $payload, ['Accept' => 'application/json'])->assertOk()->json('id');
        $this->getJson("/api/v1/admin/competitions/$id")->assertJsonCount(0, 'questions')->assertJsonPath('contest.prizes.0.sch', 2);
        $this->postJson("/api/v1/admin/competitions/$id", ['status' => 'open'])->assertUnprocessable();
        $cloud = $this->mock(FeedImages::class);
        $cloud->shouldReceive('upload')->times(3)->andReturnUsing(fn () => FeedImages::PREFIX.bin2hex(random_bytes(16)));
        $files = [];
        foreach (['gold', 'silver', 'bronze'] as $name) {
            $files[$name] = UploadedFile::fake()->createWithContent($name.'.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='));
        }
        $this->post("/api/v1/admin/competitions/$id/medals", $files, ['Accept' => 'application/json'])->assertOk();
        $this->getJson("/api/v1/admin/competitions/$id")->assertJsonStructure(['medals' => ['gold', 'silver', 'bronze']]);
        $url = $this->getJson("/api/v1/admin/competitions/$id")->json('medals.gold');
        $root = auth()->user();
        $member = User::factory()->create()->refresh();
        $this->actingAs($member)->get($url)->assertNotFound();
        $this->actingAs($root);
        $this->postJson("/api/v1/admin/competitions/$id/questions", compact('questions'))->assertOk();
        $this->getJson('/api/v1/community')->assertJsonMissing(['title' => $payload['title']]);
        $this->postJson("/api/v1/admin/competitions/$id", ['status' => 'open'])->assertOk();
        $cloud->shouldReceive('read')->once()->andReturn(file_get_contents($files['gold']->getRealPath()));
        $this->actingAs($member)->get($url)->assertOk();
        $this->actingAs($root);
        $this->getJson('/api/v1/community')->assertJsonFragment(['gold' => $url])->assertJsonFragment(['title' => $payload['title']])->assertJsonMissing(['correct_answer' => 'Blue']);
        $list = $this->getJson("/api/v1/admin/competitions/$id")->assertOk()->assertJsonMissing(['correct_answer'=>'Blue']);
        $qid = $list->json('questions.1.id');
        $this->getJson("/api/v1/admin/competitions/$id?edit=$qid")->assertOk()->assertJsonPath('questions.1.answers.0.correct_answer', 'Blue');
        $this->actingAs(User::factory()->create()->refresh())->getJson("/api/v1/admin/competitions/$id")->assertForbidden();
        $this->postJson("/api/v1/admin/competitions/$id/questions", compact('questions'))->assertForbidden();
        $this->assertDatabaseHas('competition_text_answers', ['correct_answer' => 'Blue']);
        $this->assertDatabaseHas('competition_options', ['option_text' => 'Right', 'is_correct' => true]);
    }

    public function test_creator_changes_drafts_only_and_admin_can_edit_and_remove_after_open(): void
    {
        $creator=User::factory()->create()->refresh();
        $admin=User::factory()->create()->refresh();
        Role::firstOrCreate(['name'=>'admin'])->users()->attach($admin,['assigned_at'=>now()]);
        $role=Role::firstOrCreate(['name'=>'quiz_test_author']);
        $role->permissions()->sync([DB::table('permissions')->where('name','competition.create')->value('id')]);
        $role->users()->attach($creator,['assigned_at'=>now()]);
        $base='/api/v1/admin/competitions';
        $id=$this->actingAs($creator)->postJson($base,[
            'title'=>'Editable','start_at'=>now('Asia/Ho_Chi_Minh')->addHour()->format('Y-m-d\TH:i'),'max_participants'=>20
        ])->assertOk()->json('id');
        $url="$base/$id";
        $q=['text'=>'One','answer'=>'One','points'=>1,'seconds'=>30,'type'=>'text'];
        $this->postJson("$url/questions",['questions'=>[$q,$q,$q]])->assertOk();
        [$a,$b,$c]=array_column($this->getJson($url)->json('questions'),'id');
        $edit=['edit'=>$b,'questions'=>[['text'=>'Changed']+$q]];
        $this->postJson("$url/questions",$edit)->assertOk();
        $this->deleteJson("$url/questions/$a")->assertOk();
        $this->getJson($url)->assertJsonCount(2,'questions')->assertJsonPath('questions.0.question_text','Changed');
        $this->actingAs($admin)->postJson($url,['status'=>'open'])->assertOk();
        $this->actingAs($creator)->postJson("$url/questions",$edit)->assertForbidden();
        $this->deleteJson("$url/questions/$b")->assertForbidden();
        $this->actingAs($admin)->deleteJson("$url/questions/$b")->assertOk();
        $this->travel(2)->hours();
        $this->postJson("$url/questions",['edit'=>$c,'questions'=>[$q]])->assertOk();
        $last=$this->getJson($url)->assertJsonCount(1,'questions')->json('questions.0.id');
        $this->deleteJson("$url/questions/$last")->assertOk();
        $this->getJson($url)->assertJsonCount(0,'questions');
    }
}
