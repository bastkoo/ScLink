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

    public function test_role_labels_follow_users_and_are_not_client_supplied(): void
    {
        $actor = User::factory()->create()->refresh();
        $viewer = User::factory()->create()->refresh();
        foreach (['moderator' => 'CTV', 'sch_manager' => 'Manager', 'super_admin' => 'Admin'] as $role => $label) {
            \App\Models\Role::firstOrCreate(['name' => $role])->users()->attach($actor, ['assigned_at' => now()]);
            $this->actingAs($actor)->postJson('/api/v1/posts', ['type' => 'chat', 'content' => 'Role test', 'role_label' => 'Fake'])
                ->assertCreated()->assertJsonPath('role_label', $label);
            $this->actingAs($viewer)->getJson("/api/v1/profiles/$actor->id")->assertJsonPath('role_label', $label);
            $this->getJson("/api/v1/me/chats/$actor->id")->assertJsonPath('peer.role_label', $label);
            $this->getJson('/api/v1/me/chats?q='.urlencode($actor->username))->assertJsonFragment(['role_label' => $label]);
        }
    }

    public function test_question_curriculum(): void
    {
        $this->getJson('/api/v1/curriculum')->assertOk()->assertJsonCount(12)->assertJsonPath('11.grade', 12);
        $this->actingAs(User::factory()->create()->refresh());
        $url = '/api/v1/posts';
        $body = ['type'=>'qa','content'=>'Question'];
        $this->postJson($url, $body)->assertJsonValidationErrors(['grade','subject_code']);
        $this->postJson($url, $body+['grade'=>2,'subject_code'=>'physics'])->assertUnprocessable();
        $id = $this->postJson($url, $body+['grade'=>5,'subject_code'=>'primary_science'])
            ->assertCreated()->assertJsonPath('subject','Khoa học')->json('id');
        $this->patchJson("$url/$id", $body+['grade'=>9,'subject_code'=>'physics'])->assertUnprocessable();
        $this->patchJson("$url/$id", $body+['grade'=>10,'subject_code'=>'physics'])->assertOk()->assertJsonPath('grade',10);
        $this->getJson("/api/v1/questions/$id")->assertJsonPath('question.subject','Vật lí');
    }

    public function test_publication_requires_an_active_account(): void
    {
        $this->postJson('/api/v1/posts', ['type'=>'chat','content'=>'before'])->assertUnauthorized();
        $this->postJson('/api/v1/confessions', ['type'=>'chat','content'=>'Guest letter'])->assertStatus(202);
        $letter = Post::where('content', 'Guest letter')->sole();
        $this->assertSame('confession', $letter->post_type);
        $this->assertSame('hidden', $letter->status);
        $this->assertNull($letter->user_id);
        $this->assertDatabaseHas('confession_reviews', ['post_id' => $letter->id, 'approved' => null]);
        $user = User::factory()->create(['status' => 'locked'])->refresh();
        $this->actingAs($user)->postJson('/api/v1/posts', ['type'=>'chat','content'=>'before'])->assertForbidden();
    }

    public function test_post_author_and_moderation_controls(): void
    {
        $author=User::factory()->create()->refresh();
        $other=User::factory()->create()->refresh();
        $id=$this->actingAs($author)->postJson('/api/v1/posts',['type'=>'qa','grade'=>7,'subject_code'=>'math','content'=>'#before'])->assertCreated()->json('id');
        $url="/api/v1/posts/$id";
        $item=Post::findOrFail($id);
        $item->images()->create(['image_url'=>'/image1','sort_order'=>0]);
        $item->images()->create(['image_url'=>'/image2','sort_order'=>1]);
        $this->postJson("$url/comments",['content'=>'Keep'])->assertCreated();
        $this->post($url,['_method'=>'PATCH','content'=>'#after','remove'=>['/image1'],'user_id'=>$other->id],['Accept'=>'application/json'])
            ->assertOk()->assertJsonPath('images',['/image2'])->assertJsonPath('comments',1)->assertJsonPath('author',$author->username);
        $this->assertDatabaseHas('post_hashtags',['post_id'=>$id,'tag'=>'after']);
        $this->actingAs($other)->patchJson($url,['content'=>'wrong'])->assertForbidden();
        $this->deleteJson($url)->assertForbidden();
        foreach(['moderator','admin','sch_manager','super_admin'] as $role){
            $mod=User::factory()->create()->refresh();
            \App\Models\Role::where('name',$role)->firstOrFail()->users()->attach($mod,['assigned_at'=>now()]);
            $this->actingAs($mod)->patchJson($url,['content'=>$role])->assertOk()->assertJsonPath('can_manage',true);
        }
        $this->deleteJson($url)->assertOk();
        $this->assertDatabaseHas('posts',['id'=>$id,'status'=>'deleted']);
        $this->getJson("$url/comments")->assertNotFound();
        $this->actingAs($author)->patchJson($url,['content'=>'restore'])->assertNotFound();
        $own=$this->postJson('/api/v1/posts',['type'=>'chat','content'=>'mine'])->json('id');
        $this->deleteJson("/api/v1/posts/$own")->assertOk();
    }

    public function test_only_active_accounts_can_comment_and_authenticated_users_can_like_once(): void
    {
        $author = User::factory()->create()->refresh();
        $this->actingAs($author);
        $base = '/api/v1/posts';
        $this->postJson($base, ['type' => 'qa', 'content' => '  '])->assertUnprocessable();
        $post = $this->postJson($base, ['type' => 'qa', 'grade'=>8, 'subject_code'=>'math', 'content' => 'Tính $x^2$'])
            ->assertCreated()->assertJsonPath('author', $author->username)->assertJsonMissingPath('guest_id')->json('id');
        auth()->logout();
        $this->postJson("$base/$post/comments", ['content' => 'Guest'])->assertUnauthorized();
        $locked = User::factory()->create()->refresh();
        $locked->status = 'locked';
        $this->actingAs($locked)->postJson("$base/$post/comments", ['content' => 'Locked'])->assertForbidden();
        $this->actingAs($author);
        $comment = $this->postJson("$base/$post/comments", ['content' => 'Đáp án'])
            ->assertCreated()->assertJsonPath('likes', 0)->json('id');
        auth()->logout();
        $this->postJson("$base/$post/comments", ['content' => 'Reply', 'parent_id' => $comment])->assertUnauthorized();
        $this->getJson("$base/$post/comments")->assertOk()->assertJsonCount(1, 'items');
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
        ])->assertCreated()->assertJsonPath('author', 'SchoLink CONFESSTIONS')->assertJsonPath('role_label', null)->assertJsonMissingPath('user_id');
        $id = $response->json('id');
        $image = $response->json('images.0');
        $etag = $this->get($image)->assertOk()->headers->get('ETag');
        $this->assertNotEmpty($etag);
        $this->get($image, ['If-None-Match' => $etag])->assertStatus(304);
        $this->postJson("/api/v1/posts/$id/comments", ['content' => 'Xin chào'])
            ->assertCreated()->assertJsonPath('author', 'SchoLink CONFESSTIONS');
        $this->getJson('/api/v1/posts?type=confession&q=Xin')->assertJsonPath('items.0.author', 'SchoLink CONFESSTIONS');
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
            $this->postJson('/api/v1/posts', ['type' => $type, 'content' => $term] + ($type === 'qa' ? ['grade'=>3,'subject_code'=>'math'] : []))->assertCreated();
        }
        foreach (['', 'qa', 'chat', 'confession'] as $type) {
            $this->getJson("/api/v1/posts?q=$term".($type ? "&type=$type" : ''))
                ->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.type', $type ?: 'qa');
        }
    }
}
