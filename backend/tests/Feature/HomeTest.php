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
