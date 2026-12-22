<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use App\Services\FeedImages;
use Tests\TestCase;

class FeedTest extends TestCase
{
    use DatabaseTransactions;

    private function admin(User $user): void
    {
        $this->actingAs($user);
        \App\Models\Role::firstOrCreate(['name'=>'admin'])->users()->attach($user,['assigned_at'=>now()]);
    }

    public function test_guest_can_publish_comment_and_like_once(): void
    {
        $base = '/api/v1/posts';
        $this->postJson($base, ['type' => 'qa', 'content' => '  '])->assertUnprocessable();
        $post = $this->postJson($base, ['type' => 'qa', 'content' => 'Tính $x^2$'])
            ->assertCreated()->assertJsonPath('author', 'Khách')->assertJsonMissingPath('guest_id')->json('id');
        $comment = $this->postJson("$base/$post/comments", ['content' => 'Đáp án'])
            ->assertCreated()->assertJsonPath('likes', 0)->json('id');
        $this->putJson("$base/$post/like")->assertUnauthorized();
        $this->withSession(['feed_guest' => (string) \Illuminate\Support\Str::uuid()]);
        $this->actingAs(User::factory()->create()->refresh());
        foreach (["$base/$post/like", "/api/v1/comments/$comment/like"] as $url) {
            $this->putJson($url)->assertOk()->assertJson(['likes' => 1, 'liked' => true]);
            $this->putJson($url)->assertJsonPath('likes', 1);
        }
        $this->getJson("$base?type=qa")->assertJsonPath('items.0.liked', true)->assertJsonPath('items.0.comments', 1);
        $this->getJson("$base/$post/comments")->assertJsonPath('items.0.liked', true);
        $this->deleteJson("/api/v1/comments/$comment/like")->assertJsonPath('likes', 0);
        $this->actingAs(User::factory()->create()->refresh());
        $this->deleteJson("$base/$post/like")->assertJson(['likes' => 1, 'liked' => false]);
        $this->putJson("$base/$post/like")->assertJsonPath('likes', 2);
        $this->deleteJson("$base/$post/like")->assertJsonPath('likes', 1);
    }

    public function test_anonymous_author_images_and_private_content(): void
    {
        $cloud = $this->mock(FeedImages::class);
        $user = User::factory()->create()->refresh();
        $this->actingAs($user);
        $this->admin($user);
        $file = UploadedFile::fake()->createWithContent('one.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='));
        $cloud->shouldReceive('upload')->once()->andReturn(FeedImages::PREFIX.str_repeat('a', 32));
        $cloud->shouldReceive('read')->once()->andReturn(file_get_contents($file->getRealPath()));
        $response = $this->postJson('/api/v1/posts', [
            'type' => 'confession', 'content' => 'Xin chào', 'images' => [$file],
        ])->assertCreated()->assertJsonPath('author', 'Ẩn danh')->assertJsonMissingPath('user_id');
        $id = $response->json('id');
        $image = $response->json('images.0');
        $etag = $this->get($image)->assertOk()->headers->get('ETag');
        $this->assertNotEmpty($etag);
        $this->get($image, ['If-None-Match' => $etag])->assertStatus(304);
        $this->postJson("/api/v1/posts/$id/comments", ['content' => 'Xin chào'])
            ->assertCreated()->assertJsonPath('author', 'Ẩn danh');
        $this->getJson('/api/v1/posts?type=confession&q=Xin')->assertJsonPath('items.0.author', 'Ẩn danh');
        Post::findOrFail($id)->update(['status' => 'hidden']);
        $this->get($image, ['If-None-Match' => $etag])->assertNotFound();
        $this->putJson("/api/v1/posts/$id/like")->assertNotFound();
        $this->getJson("/api/v1/posts/$id/comments")->assertNotFound();
    }

    public function test_previews_and_nested_replies_are_scoped_to_the_post(): void
    {
        $this->actingAs(User::factory()->create()->refresh());
        $posts = '/api/v1/posts';
        $first = $this->postJson($posts, ['type' => 'chat', 'content' => 'A'])->json('id');
        $second = $this->postJson($posts, ['type' => 'chat', 'content' => 'B'])->json('id');
        foreach ([$first, $second] as $id) {
            foreach (range(1, 3) as $n) {
                $root = $this->postJson("$posts/$id/comments", ['content' => "Root $n"])->assertCreated()->json('id');
            }
        }
        $body = ['content' => 'Reply', 'parent_id' => $root];
        $this->postJson("$posts/$first/comments", $body)->assertJsonValidationErrors('parent_id');
        $url = "$posts/$second/comments";
        $reply = $this->postJson($url, $body)->assertCreated()->json('id');
        $this->postJson($url, ['content' => 'Nested', 'parent_id' => $reply])->assertCreated();
        $page = $this->getJson($posts.'?type=chat')->assertOk()->assertJsonCount(2, 'items.0.preview')
            ->assertJsonCount(2, 'items.1.preview')->assertJsonPath('items.0.comments', 5)
            ->assertJsonPath('items.0.roots', 3)->assertJsonPath('items.0.preview.0.id', $root)
            ->assertJsonPath('items.0.preview.0.replies', 1);
        $cursor = $page->json('items.0.preview.1.id');
        $this->getJson("$url?before=$cursor")->assertJsonCount(1, 'items')->assertJsonPath('items.0.content', 'Root 1');
        $this->getJson("$url?parent_id=$root")->assertJsonPath('items.0.replies', 1);
        $this->getJson("$url?parent_id=$reply")->assertJsonPath('items.0.content', 'Nested');
    }

    public function test_search_and_home_keep_channels_separate(): void
    {
        $term = bin2hex(random_bytes(8));
        $this->admin(User::factory()->create()->refresh());
        foreach (['qa', 'chat', 'confession'] as $type) {
            $this->postJson('/api/v1/posts', ['type' => $type, 'content' => $term])->assertCreated();
        }
        foreach (['', 'qa', 'chat', 'confession'] as $type) {
            $this->getJson("/api/v1/posts?q=$term".($type ? "&type=$type" : ''))
                ->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.type', $type ?: 'qa');
        }
    }
}
