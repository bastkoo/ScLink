<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class HomeTest extends TestCase
{
    use DatabaseTransactions;

    public function test_birthday_follows_vietnam_time_and_respects_anonymity(): void
    {
        $this->travelTo(Carbon::parse('2026-12-21 17:05:00', 'UTC'));
        $user = User::factory()->create()->refresh();
        $user->profile()->create(['full_name' => 'An', 'birthday' => '2005-12-22', 'avatar' => 'avatar.jpg']);
        $this->getJson("/api/v1/profiles/$user->id")->assertJsonPath('birthdayToday', true)
            ->assertJsonMissingPath('profile.birthday');
        $this->actingAs($user)->getJson('/api/v1/auth/session?home=1')->assertJsonPath('user.birthdayToday', true);
        $post = $user->posts()->create(['post_type' => 'chat', 'content' => 'hello']);
        $this->postJson("/api/v1/posts/$post->id/comments", ['content' => 'test'])->assertJsonPath('birthdayToday', true);
        $this->getJson("/api/v1/posts?type=chat&board=1&post=$post->id")->assertJsonPath('items.0.birthdayToday', true)
            ->assertJsonPath('items.0.preview.0.avatar', 'avatar.jpg');
        $anon = $user->posts()->create(['post_type' => 'confession', 'is_anonymous' => true, 'content' => 'secret']);
        $this->postJson("/api/v1/posts/$anon->id/comments", ['content' => 'reply'])->assertJsonPath('birthdayToday', false);
        $this->getJson("/api/v1/posts?type=chat&board=1&post=$anon->id")->assertJsonPath('items.0.birthdayToday', false)
            ->assertJsonPath('items.0.avatar', null)->assertJsonPath('items.0.preview.0.avatar', null);
        $this->travel(1)->day();
        $this->getJson("/api/v1/profiles/$user->id")->assertJsonPath('birthdayToday', false);
    }

    public function test_registration_checks_clock_capacity_and_duplicate(): void
    {
        $u = User::factory()->create()->refresh();
        $other = User::factory()->create()->refresh();
        $id = DB::table('competitions')->insertGetId(['creator_id' => $u->id, 'title' => 'Quiz', 'max_participants' => 1,
            'start_at' => now()->addHour(), 'end_at' => now()->addHours(2), 'duration_minutes' => 10, 'status' => 'open']);
        $url = "/api/v1/competitions/$id/register";
        $this->postJson($url)->assertUnauthorized();
        $this->actingAs($u)->postJson($url)->assertOk();
        $this->postJson($url)->assertOk();
        $this->assertSame(1, DB::table('competition_registrations')->where('competition_id', $id)->count());
        $contest = collect($this->getJson('/api/v1/community')->assertOk()->json('contests'))->firstWhere('id', $id);
        $this->assertTrue($contest['registered']);
        $this->assertEquals(1, $contest['occupied']);
        $this->actingAs($other)->postJson($url)->assertUnprocessable();
        DB::table('competitions')->where('id', $id)->update(['max_participants' => 2]);
        $this->travel(1)->hour();
        $this->postJson($url)->assertUnprocessable();
        $this->travel(1)->hour();
        $this->getJson('/api/v1/community')->assertJsonMissing(['id' => $id, 'title' => 'Quiz']);
        $this->getJson('/api/v1/community?history=1')->assertJsonFragment(['id' => $id, 'title' => 'Quiz']);
        foreach (['finished', 'draft', 'cancelled'] as $status) {
            DB::table('competitions')->where('id', $id)->update(['status' => $status]);
            $this->getJson('/api/v1/community')->assertJsonMissing(['id' => $id, 'title' => 'Quiz']);
            $list = collect($this->getJson('/api/v1/community?history=1')->json('contests'));
            $this->assertSame($status === 'finished', $list->contains('id', $id));
        }
    }

    public function test_completed_contest_shows_only_fifteen_highest_scores(): void
    {
        $users = User::factory()->count(17)->create();
        $id = DB::table('competitions')->insertGetId(['creator_id' => $users->first()->id, 'title' => 'Results',
            'start_at' => now()->subHours(2), 'end_at' => now()->subHour(), 'status' => 'open',
            'duration_minutes' => 10, 'max_participants' => 20]);
        foreach ($users as $score => $user) {
            DB::table('competition_submissions')->insert(['competition_id' => $id, 'user_id' => $user->id,
                'score' => $score, 'status' => 'graded', 'started_at' => now()->subHours(2),
                'submitted_at' => now()->subMinutes(115)]);
        }
        $this->getJson("/api/v1/competitions/$id/board")->assertOk()->assertJsonPath('ended', true)
            ->assertJsonStructure(['rows' => [['user_id', 'avatar']]])->assertJsonCount(15, 'rows')->assertJsonPath('rows.0.score', 16)->assertJsonPath('rows.14.score', 2);
    }

    public function test_medals_follow_the_final_ranking_and_are_not_duplicated(): void
    {
        $users = User::factory()->count(4)->create();
        $id = DB::table('competitions')->insertGetId(['creator_id' => $users->first()->id, 'title' => 'Medals',
            'start_at' => now()->subHour(), 'end_at' => now()->addMinute(), 'status' => 'open',
            'duration_minutes' => 10, 'max_participants' => 4]);
        foreach ($users as $i => $user) {
            DB::table('competition_submissions')->insert(['competition_id' => $id, 'user_id' => $user->id,
                'score' => [1, 8, 8, 4][$i], 'status' => 'graded', 'started_at' => now()->subHour(),
                'submitted_at' => now()->subMinutes(54 + $i)]);
        }
        DB::table('competitions')->where('id',$id)->update(['prizes'=>json_encode([['sch'=>14,'beans'=>17],['sch'=>8,'beans'=>11],['sch'=>2,'beans'=>5]])]);
        $badges = [];
        foreach (['gold','silver','bronze'] as $medal) {
            $bid = DB::table('badges')->insertGetId(['name'=>$medal,'badge_type'=>'competition','image_url'=>"/$medal.png"]);
            $badges[] = $bid;
            DB::table('competition_medals')->insert(['competition_id'=>$id,'medal'=>$medal,'badge_id'=>$bid]);
        }
        $this->assertSame(0, \App\Services\CompetitionAwards::distribute(contest: $id));
        $this->travel(2)->minutes();
        $this->getJson("/api/v1/profiles/{$users[2]->id}")->assertOk()->assertJsonPath('sch',14)->assertJsonPath('badges.0.image','/gold.png')
            ->assertJsonPath('badges.0.competition_id', $id)->assertJsonPath('badges.0.medal', 'gold')
            ->assertJsonPath('badges.0.competition_title', DB::table('competitions')->where('id', $id)->value('title'));
        $this->actingAs($users[1]->refresh())->getJson('/api/v1/me')->assertOk()->assertJsonPath('badges.0.image','/silver.png');
        $this->assertSame(0, \App\Services\CompetitionAwards::distribute(contest: $id));
        $this->assertDatabaseHas('user_badges',['user_id'=>$users[3]->id,'badge_id'=>$badges[2]]);
        foreach ([2=>[14,17],1=>[8,11],3=>[2,5],0=>[0,0]] as $i=>[$sch,$beans]) {
            $this->assertEquals($sch,\App\Services\PetCare::sch($users[$i]->id));
            $this->assertEquals($beans,\App\Services\PetCare::balance($users[$i]->id));
        }
        $this->assertSame(3,DB::table('user_badges')->whereIn('badge_id',$badges)->count());
    }

    public function test_notice_preview_and_detail(): void
    {
        $user = User::factory()->create()->refresh();
        $common = ['author_id' => $user->id, 'content' => str_repeat('Tin mới ', 80), 'created_at' => now()];
        $first = DB::table('announcements')->insertGetId($common + ['title' => 'First']);
        $second = DB::table('announcements')->insertGetId($common + ['title' => 'Second']);
        $home = $this->getJson('/api/v1/community')->assertJsonPath('announcements.0.id', $second);
        $this->assertLessThan(mb_strlen($common['content']), mb_strlen($home->json('announcements.0.content')));
        $this->getJson("/api/v1/announcements/$second")->assertJsonPath('item.content', $common['content'])
            ->assertJsonPath('recent.0.id', $first)->assertJsonMissingPath('recent.0.content');
    }
}
