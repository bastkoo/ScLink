<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Services\FeedImages;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ClubTest extends TestCase
{
    use DatabaseTransactions;

    public function test_club_lifecycle(): void
    {
        $base = '/api/v1/clubs';
        $owner = User::factory()->create()->refresh();
        $guest = User::factory()->create()->refresh();
        $admin = User::factory()->create()->refresh();
        Role::firstOrCreate(['name' => 'admin'])->users()->attach($admin, ['assigned_at' => now()]);
        $this->actingAs($admin)->postJson("$base/settings", ['threshold' => 100])->assertOk();
        $this->postJson("$base/settings", ['rewards_sch' => [1,2,3,4,-1]])->assertUnprocessable();
        $this->postJson("$base/settings", ['beans' => [25,20,15,10,5], 'rewards_sch' => [100,70,60,40,20]])->assertOk();
        $this->getJson($base)->assertJsonPath('rewards_sch.2', 60)->assertJsonPath('beans.0', 25);
        $logo = UploadedFile::fake()->createWithContent('test.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='));
        $cloud = $this->mock(FeedImages::class);
        $cloud->shouldReceive('discard');
        $cloud->shouldReceive('upload')->times(3)->andReturn('/logo', '/replacement', '/post-photo');
        $body = ['name' => 'Test '.$owner->id, 'approval' => 1, 'invites' => $guest->username, 'logo' => $logo];
        $this->actingAs($owner)->postJson($base, $body)->assertUnprocessable();
        DB::table('user_points')->insert(['user_id' => $owner->id, 'updated_at' => now(), 'sch_points' => 100]);
        $id = $this->postJson($base, $body)->assertCreated()->json('id');
        $url = "$base/$id";
        $this->getJson($url)->assertJsonPath('sch', 100)->assertJsonPath('club.score', 0);
        $this->postJson($url, ['action' => 'leave'])->assertForbidden();
        $this->postJson($url, ['action' => 'gift', 'amount' => 10, 'reason' => 'test'])->assertForbidden();
        $this->actingAs($guest)->getJson('/api/v1/me/inbox')->assertJsonPath('notifications.0.club_id', $id);
        $this->postJson($url, ['action' => 'join'])->assertOk();
        $this->postJson($url, ['action' => 'post', 'content' => 'no'])->assertForbidden();
        $this->actingAs($owner)->postJson($url, ['action' => 'promote', 'target' => $guest->id])->assertOk();
        $this->actingAs($guest)->postJson($url, ['action' => 'post', 'content' => 'hello'])->assertOk();
        $this->getJson("/api/v1/profiles/$guest->id")->assertJsonPath('club.id', $id);
        $post = $this->postJson('/api/v1/posts', ['type' => 'chat', 'content' => 'sample'])->assertJsonPath('club.id', $id)->json('id');
        $comment = $this->postJson("/api/v1/posts/$post/comments", ['content' => 'answer'])->assertJsonPath('club.id', $id)->json('id');
        $this->actingAs($owner)->putJson("/api/v1/comments/$comment/like")->assertOk();
        DB::table('user_points')->where('user_id', $owner->id)->increment('sch_points', 3);
        $this->getJson($url)->assertJsonPath('club.score', 30);
        $this->deleteJson("/api/v1/comments/$comment/like")->assertOk();
        $this->actingAs($admin)->postJson($url, ['action' => 'gift', 'amount' => 9, 'reason' => 'test'])->assertOk();
        $this->getJson($url)->assertJsonPath('club.score', 39);
        $this->getJson($base)->assertOk();
        $this->postJson($url, ['action' => 'join'])->assertOk();
        $this->actingAs($owner)->postJson($url, ['action' => 'approve', 'target' => $admin->id])->assertOk();
        $this->postJson($url, ['action' => 'promote', 'target' => $admin->id])->assertOk();
        $this->postJson($url, ['action' => 'approval', 'approval' => false])->assertOk();
        $users = User::factory()->count(13)->create();
        foreach ($users->take(12) as $user) {
            $this->actingAs($user->refresh())->postJson($url, ['action' => 'join'])->assertOk();
        }
        $this->actingAs($users->last()->refresh())->postJson($url, ['action' => 'join'])->assertUnprocessable();
        $next = $users->first()->id;
        $this->actingAs($owner)->postJson($url, ['action' => 'promote', 'target' => $next])->assertUnprocessable();
        $this->actingAs($guest)->postJson($url, ['action' => 'post', 'content' => 'original'])->assertOk();
        $story = ['post_id' => $this->getJson($url)->json('posts.data.0.id')];
        $this->actingAs($owner)->postJson($url, $story + ['action' => 'edit_post', 'content' => 'board edit'])->assertOk();
        $this->postJson($url, ['action' => 'demote', 'target' => $guest->id])->assertOk();
        $this->postJson($url, ['action' => 'promote', 'target' => $next])->assertOk();
        $this->actingAs($guest)->postJson($url, ['action' => 'post', 'content' => 'blocked'])->assertForbidden();
        $this->postJson($url, $story + ['action' => 'comment', 'content' => 'reply'])->assertOk();
        $this->getJson($url)->assertJsonPath('posts.data.0.comments.0.content', 'reply');
        $this->postJson($url, ['action' => 'leave'])->assertOk();
        $this->postJson($url, $story + ['action' => 'comment', 'content' => 'outside'])->assertForbidden();
        $this->postJson($url, $story + ['action' => 'edit_post', 'content' => 'author edit'])->assertOk();
        $this->getJson($url)->assertJsonPath('posts.data.0.content', 'author edit');
        $this->postJson($url, $story + ['action' => 'delete_post'])->assertOk();
        $this->getJson($url)->assertJsonCount(1, 'posts.data')->assertJsonPath('posts.data.0.content', 'hello');
        $this->postJson($url, $story + ['action' => 'edit_post', 'content' => 'hidden'])->assertNotFound();
        DB::table('user_points')->insert(['user_id' => $guest->id, 'updated_at' => now(), 'sch_points' => 200]);
        $this->getJson($url)->assertJsonPath('club.score', 39);
        $remove = ['action' => 'remove_logo', 'logo' => '/logo'];
        $this->actingAs($owner)->postJson($url, $remove)->assertForbidden();
        $upload = ['action' => 'logo', 'logo' => $logo];
        $this->postJson($url, $upload)->assertUnprocessable();
        $this->actingAs($admin)->postJson($url, $remove)->assertOk();
        $this->getJson($url)->assertJsonPath('club.logo', null);
        $this->actingAs($guest)->postJson($url, $upload)->assertForbidden();
        $this->actingAs($owner)->postJson($url, $upload)->assertOk();
        $rich = 'SL1:[["t","Hello",1]]';
        $this->postJson($url, ['action' => 'post', 'content' => $rich, 'images' => [$logo]])->assertOk();
        $this->getJson($url)->assertJsonPath('club.logo', '/replacement')->assertJsonPath('posts.data.0.content', $rich)->assertJsonPath('posts.data.0.images.0', '/post-photo');
        $dissolve = ['action' => 'dissolve', 'confirm' => $body['name']];
        $this->postJson($url, $dissolve)->assertForbidden();
        $this->actingAs($admin)->postJson($url, ['action' => 'dissolve', 'confirm' => 'wrong'])->assertUnprocessable();
        $this->postJson($url, $dissolve)->assertOk();
        foreach (['club_posts', 'club_pending', 'club_points', 'club_members'] as $table) {
            $this->assertDatabaseMissing($table, ['club_id' => $id]);
        }
        $this->assertDatabaseMissing('club_post_images', ['image_url' => '/post-photo']);
        $this->assertDatabaseHas('user_points', ['user_id' => $owner->id, 'sch_points' => 103]);
        $this->getJson($url)->assertNotFound();
    }
}
