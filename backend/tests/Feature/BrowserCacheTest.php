<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use App\Services\FeedImages;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class BrowserCacheTest extends TestCase
{
    use DatabaseTransactions;

    public function test_only_catalog_can_be_reused_without_contacting_server(): void
    {
        $catalog = $this->getJson('/api/v1/curriculum')->assertOk()->assertJsonCount(12);
        $this->assertSame(86400, $catalog->getMaxAge());
        $this->assertTrue($catalog->headers->hasCacheControlDirective('private'));
        $this->getJson('/api/v1/curriculum', ['If-None-Match' => $catalog->getEtag()])->assertStatus(304);
        foreach (['auth/session', 'home-board'] as $route) {
            $response = $this->getJson('/api/v1/'.$route)->assertOk();
            $this->assertTrue($response->headers->hasCacheControlDirective('no-store'));
        }
    }

    public function test_media_permissions_are_rechecked_before_returning_304(): void
    {
        $post = Post::create(['user_id' => User::factory()->create()->id, 'post_type' => 'chat', 'content' => 'Test']);
        $key = bin2hex(random_bytes(16));
        $url = FeedImages::PREFIX.$key;
        $post->images()->create(['image_url' => $url]);
        $this->mock(FeedImages::class)->shouldNotReceive('read');
        $headers = ['If-None-Match' => '"thumb-'.$key.'"'];
        $this->get($url.'?thumb=1', $headers)->assertStatus(304);
        $post->update(['status' => 'deleted']);
        $missing = $this->getJson($url.'?thumb=1', $headers)->assertNotFound();
        $this->assertTrue($missing->headers->hasCacheControlDirective('no-store'));
    }
}
