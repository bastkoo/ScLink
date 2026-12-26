<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use App\Services\FeedImages;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use DatabaseTransactions;

    public function test_gender_is_optional_and_limited_to_the_two_profile_choices(): void
    {
        $this->actingAs(User::factory()->create()->refresh());
        foreach (['Nam', 'Nữ', null] as $gender) {
            $this->postJson('/api/v1/me', ['full_name' => 'Lan', 'gender' => $gender])->assertOk();
            $this->getJson('/api/v1/me')->assertJsonPath('profile.gender', $gender);
        }
        $this->postJson('/api/v1/me', ['full_name' => 'Lan', 'gender' => 'invalid'])
            ->assertJsonValidationErrors('gender');
    }

    public function test_private_profile_and_avatar_update(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized();
        $user = User::factory()->create()->refresh();
        $this->actingAs($user);
        $fields = ['full_name' => 'An', 'email' => 'new_'.bin2hex(random_bytes(6)).'@example.org'];
        $this->postJson('/api/v1/me', $fields)->assertJsonValidationErrors('current_password');
        $image = UploadedFile::fake()->createWithContent('photo.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='));
        $url = FeedImages::PREFIX.str_repeat('e', 32);
        $cloud = $this->mock(FeedImages::class);
        $cloud->shouldReceive('upload')->once()->andReturn($url);
        $cloud->shouldReceive('read')->twice()->andReturn(file_get_contents($image->getRealPath()));
        $this->postJson('/api/v1/me', $fields + ['current_password' => 'password', 'avatar' => $image, 'birthday' => '2006-12-01'])->assertOk();
        $this->actingAs($user->fresh())->getJson('/api/v1/me?edit=1')->assertJsonPath('profile.avatar', $url)
            ->assertJsonPath('profile.full_name', 'An')->assertJsonPath('email', $fields['email']);
        $this->get($url)->assertOk();
        $this->actingAs(User::factory()->create()->refresh())->get($url)->assertOk();
        $this->getJson("/api/v1/profiles/$user->id")->assertJsonPath('profile.avatar', $url)
            ->assertJsonMissingPath('profile.birthday')->assertJsonMissingPath('email');
    }

    public function test_profile_stats_notifications_and_paging(): void
    {
        $user = User::factory()->create()->refresh();
        $other = User::factory()->create()->refresh();
        $this->actingAs($user);
        $question = Post::create(['user_id' => $other->id, 'post_type' => 'qa', 'content' => 'test']);
        $answer = $question->comments()->create(['user_id' => $user->id, 'content' => 'reply']);
        $answer->likes()->create(['user_id' => $other->id]);
        $user->posts()->create(['post_type' => 'qa', 'content' => 'test']);
        foreach (range(1, 11) as $i) {
            $user->posts()->create(['post_type' => 'chat', 'content' => "Test $i"]);
        }
        $this->getJson('/api/v1/me')->assertJsonPath('questions', 1)->assertJsonPath('answers', 1);
        $this->getJson('/api/v1/me/posts?type=confession')->assertUnprocessable();
        $this->getJson('/api/v1/me/posts')->assertJsonPath('total', 11)->assertJsonPath('data.0.type', 'chat');
        $this->getJson('/api/v1/me/posts?type=chat')->assertJsonCount(10, 'data')->assertJsonPath('last_page', 2);
        $this->getJson('/api/v1/me/posts?type=chat&page=2')->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/me/inbox')->assertOk()->assertJsonPath('notifications.0.kind', 'comment_like');
        $this->actingAs($other)->getJson('/api/v1/me/posts?type=chat')->assertJsonCount(0, 'data');
    }

    public function test_post_and_chat_page_boundaries(): void
    {
        $user = User::factory()->create()->refresh();
        $peer = User::factory()->create()->refresh();
        $this->actingAs($user);
        $term = 'paging'.$user->id.'test';
        foreach (['qa', 'chat'] as $type) {
            foreach (range(1, 11) as $i) {
                $user->posts()->create(['post_type' => $type, 'content' => "$term $i"]);
            }
        }
        $qa = "/api/v1/posts?type=qa&q=$term";
        $this->getJson($qa)->assertJsonCount(10, 'items')->assertJsonPath('last_page', 2);
        $this->getJson("$qa&page=2")->assertJsonCount(1, 'items')->assertJsonPath('items.0.content', "$term 1");
        foreach (["/api/v1/posts?type=chat&board=1&q=$term", "/api/v1/profiles/$user->id/posts?stream=1"] as $url) {
            $cursor = $this->getJson($url)->assertJsonCount(10, 'items')->assertJsonPath('more', true)->json('items.9.id');
            $this->getJson("$url&before=$cursor")->assertJsonCount(1, 'items')->assertJsonPath('more', false)
                ->assertJsonPath('items.0.content', "$term 1");
        }
        foreach (range(1, 21) as $i) {
            $this->postJson("/api/v1/me/messages/to/$peer->id", ['content' => "line $i"])->assertCreated();
        }
        $url = "/api/v1/me/chats/$peer->id";
        $cursor = $this->getJson($url)->assertJsonCount(20, 'items')->assertJsonPath('more', true)
            ->assertJsonPath('items.0.content', 'line 2')->json('items.0.id');
        $this->getJson("$url?before=$cursor")->assertJsonCount(1, 'items')->assertJsonPath('more', false)
            ->assertJsonPath('items.0.content', 'line 1');
    }

    public function test_public_profile_and_direct_messages(): void
    {
        $a = User::factory()->create()->refresh();
        $b = User::factory()->create()->refresh();
        $a->points()->create(['sch_points' => 1234, 'star_points' => 42]);
        $badge = \App\Models\Badge::create(['name' => 'Học tốt', 'badge_type' => 'streak']);
        $a->badges()->attach($badge, ['earned_at' => now(), 'is_displayed' => true]);
        $this->getJson("/api/v1/profiles/$a->id")->assertJsonPath('sch', 1234)
            ->assertJsonPath('stars', 42)->assertJsonPath('title', 'Học tốt')->assertJsonPath('badges.0.name', 'Học tốt');
        $a->posts()->create(['post_type' => 'chat', 'content' => 'hello']);
        $secret = $a->posts()->create(['post_type' => 'confession', 'content' => 'secret']);
        $this->getJson("/api/v1/profiles/$a->id?edit=1")->assertOk()->assertJsonMissingPath('email')
            ->assertJsonMissingPath('profile.birthday')->assertJsonMissingPath('school');
        $this->getJson("/api/v1/profiles/$a->id/posts")->assertJsonCount(1, 'data')->assertJsonPath('data.0.profile_id', $a->id);
        $this->getJson("/api/v1/posts?type=confession&post=$secret->id")->assertJsonPath('items.0.profile_id', null);
        $this->actingAs($a)->postJson("/api/v1/me/messages/to/$a->id", ['content' => 'test'])->assertUnprocessable();
        $this->postJson("/api/v1/me/messages/to/$b->id", ['content' => 'hello'])->assertCreated();
        $this->actingAs($b)->getJson('/api/v1/me/messages')->assertJsonPath('data.0.content', 'hello');
        $this->postJson("/api/v1/me/messages/to/$a->id", ['content' => 'reply'])->assertCreated();
        $this->getJson('/api/v1/me/chats')->assertJsonPath('0.content', 'reply');
        $this->getJson('/api/v1/me/chats?q='.urlencode($a->username))->assertJsonPath('0.id', $a->id);
        $history = $this->getJson("/api/v1/me/chats/$a->id")->assertJsonCount(2, 'items')
            ->assertJsonPath('items.0.content', 'hello')->assertJsonPath('items.1.content', 'reply');
        $this->postJson("/api/v1/me/chats/$a->id/read", ['message' => $history->json('items.0.id')])->assertOk();
        $this->getJson('/api/v1/me/chats')->assertJsonPath('0.unread', 0);
        $this->actingAs($a)->getJson("/api/v1/me/chats/$b->id")->assertJsonPath('items.0.seen',true);
        $this->postJson("/api/v1/me/messages/to/$b->id", ['content'=>'second'])->assertCreated();
        $this->actingAs($b)->getJson('/api/v1/me/chats')->assertJsonPath('0.unread',1);
        $this->actingAs(User::factory()->create()->refresh())->getJson("/api/v1/me/chats/$a->id")->assertJsonCount(0, 'items');
        $this->getJson("/api/v1/profiles/$a->id")->assertJsonStructure(['sch','stars','title','badges','streak']);
        $this->assertEquals(1, DB::table('conversation_members')->where('user_id', $a->id)->count());
    }

    public function test_messages_are_scoped_and_read_count_excludes_own_messages(): void
    {
        $user = User::factory()->create()->refresh();
        $other = User::factory()->create()->refresh();
        $this->actingAs($user);
        $room = DB::table('conversations')->insertGetId(['type' => 'private']);
        DB::table('conversation_members')->insert(['user_id' => $user->id, 'conversation_id' => $room, 'joined_at' => now()->subDay()]);
        foreach ([$user, $other] as $sender) {
            DB::table('messages')->insert(['sender_id' => $sender->id, 'conversation_id' => $room, 'content' => 'test', 'created_at' => now()]);
        }
        $this->getJson('/api/v1/me/inbox?count_only=1')->assertExactJson(['unread' => 1]);
        $this->getJson('/api/v1/me/inbox')->assertJsonPath('unread', 1);
        $this->getJson('/api/v1/me/messages')->assertJsonCount(1, 'data');
        $this->postJson('/api/v1/me/messages/read')->assertOk();
        $this->getJson('/api/v1/me/inbox')->assertJsonPath('unread', 0);
        $this->actingAs($other)->getJson('/api/v1/me/messages')->assertJsonCount(0, 'data');
    }
}
