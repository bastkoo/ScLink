<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class BoardStreamTest extends TestCase
{
    use DatabaseTransactions;

    public function test_unread_priority_and_stable_scroll()
    {
        $author = User::factory()->create()->refresh();
        $reader = User::factory()->create()->refresh();
        $ids = [];
        for ($i = 0; $i < 25; $i++) {
            array_unshift($ids, $author->posts()->create(['content' => "Entry $i", 'post_type' => 'chat'])->id);
        }
        $this->getJson('/api/v1/home-board')->assertOk()->assertJsonCount(10,'items')
            ->assertJsonPath('items.0.id',$ids[0])->assertJsonStructure(['rankings'=>['monthly','overall','tags','year']]);
        $this->getJson('/api/v1/hashtags?hot=1')->assertOk()
            ->assertJsonStructure(['rank', 'rankings' => ['monthly', 'overall', 'month']]);
        $base = '/api/v1/posts?board=1&type=chat';
        $this->getJson($base)->assertJsonPath('items.0.id', $ids[0]);
        $this->actingAs($reader)->postJson('/api/v1/board/reads', ['ids' => array_slice($ids, 0, 14)])->assertOk();
        $a = $this->getJson($base)->assertJsonCount(10, 'items')->json();
        $this->getJson('/api/v1/home-board')->assertJsonCount(10,'items')->assertJsonPath('items.0.track_read',true);
        $batch = array_column($a['items'], 'id');
        $this->assertSame(array_slice($ids, 0, 3), array_slice($batch, 0, 3));
        $this->assertContains($ids[14], $batch);
        $this->postJson('/api/v1/board/reads', ['ids' => $batch])->assertOk();
        $this->assertEquals(19, DB::table('feed_reads')->where('user_id', $reader->id)->count());
        $new = $author->posts()->create(['content' => 'New', 'post_type' => 'chat']);
        $b = $this->getJson($base.'&cursor='.urlencode($a['cursor']))->assertJsonCount(10, 'items')->json();
        $c = $this->getJson($base.'&cursor='.urlencode($b['cursor']))->assertOk()->json();
        $all = array_merge($batch, array_column($b['items'], 'id'), array_column($c['items'], 'id'));
        $this->assertCount(count($all), array_unique($all));
        $this->assertEmpty(array_diff($ids, $all));
        $this->assertNotContains($new->id, $all);
        $this->getJson($base)->assertJsonPath('items.0.id', $new->id);
        $this->actingAs($author)->getJson($base.'&cursor='.urlencode($a['cursor']))->assertUnprocessable();
    }
}
