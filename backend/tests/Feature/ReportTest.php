<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ReportTest extends TestCase
{
    use DatabaseTransactions;

    public function test_reports_and_comment_rights()
    {
        [$author,$reader,$staff] = User::factory()->count(3)->create()->map->refresh();
        Role::firstOrCreate(['name' => 'moderator'])->users()->attach($staff, ['assigned_at' => now()]);
        $post = $author->posts()->create(['post_type' => 'chat', 'content' => 'post']);
        $c = $post->comments()->create(['user_id' => $author->id, 'content' => 'before']);
        $reply = $post->comments()->create(['user_id' => $reader->id, 'content' => 'reply', 'parent_id' => $c->id]);
        $url = "/api/v1/comments/$c->id";
        $base = '/api/v1/admin/reports';
        $this->actingAs($reader)->patchJson($url, ['content' => 'forbidden'])->assertForbidden();
        $this->deleteJson($url)->assertForbidden();
        $this->actingAs($author)->patchJson($url, ['content' => 'edited'])->assertOk();
        $this->actingAs($staff)->patchJson($url, ['content' => 'edited by staff'])->assertOk();
        $body = ['post_id' => $post->id, 'comment_id' => $c->id, 'reason' => 'spam'];
        $this->actingAs($reader)->postJson('/api/v1/reports', $body)->assertCreated();
        $this->postJson('/api/v1/reports', $body)->assertUnprocessable();
        $this->getJson($base)->assertForbidden();
        $this->actingAs($author)->postJson('/api/v1/reports', $body)->assertCreated();
        $rows = $this->actingAs($staff)->getJson($base)->assertOk()->assertJsonPath('data.1.reporter', $reader->username)->assertJsonPath('data.1.content', 'edited by staff')->json('data');
        $this->postJson("$base/".$rows[0]['id'], ['decision' => 'warn'])->assertOk()->assertJsonPath('warning_count', 1);
        $this->postJson("$base/".$rows[1]['id'], ['decision' => 'warn'])->assertConflict();
        $this->assertSoftDeleted($c);
        $this->assertNull($reply->refresh()->parent_id);
        $this->putJson("$url/like")->assertNotFound();
        $this->getJson("/api/v1/posts/$post->id/comments")->assertJsonCount(1, 'items');
        $this->actingAs($author)->getJson('/api/v1/me/inbox')->assertJsonFragment(['kind' => 'warning']);
        $this->postJson('/api/v1/me/notifications/read', ['event' => $rows[0]['id'], 'kind' => 'warning'])->assertOk();
        $this->actingAs($reader)->deleteJson("/api/v1/comments/$reply->id")->assertOk();
        $this->assertSoftDeleted($reply);
        unset($body['comment_id']);
        foreach (['valid', 'warn'] as $action) {
            $this->actingAs($reader)->postJson('/api/v1/reports', $body)->assertCreated();
            $id = $this->actingAs($staff)->getJson($base)->json('data.0.id');
            $this->postJson("$base/$id", ['decision' => $action])->assertOk();
            $this->assertEquals($action === 'valid' ? 'published' : 'deleted', $post->refresh()->status);
        }
        $this->assertEquals(2,$author->refresh()->warning_count);
    }
}
