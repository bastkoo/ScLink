<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use App\Services\FeedImages;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class CloudinaryTest extends TestCase
{
    use DatabaseTransactions;

    private function image(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('test.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='));
    }

    public function test_no_local_fallback_without_credentials(): void
    {
        Storage::fake('local');
        config(['services.cloudinary.url' => null]);
        $this->actingAs(User::factory()->create()->refresh())->postJson('/api/v1/posts', [
            'type' => 'chat', 'content' => 'Missing config', 'images' => [$this->image()],
        ])->assertUnprocessable()->assertJsonValidationErrors('images');
        $this->assertEmpty(Storage::disk('local')->allFiles());
    }

    public function test_partial_upload_is_rolled_back(): void
    {
        $count = Post::count();
        $cloud = $this->mock(FeedImages::class);
        $url = FeedImages::PREFIX.str_repeat('a', 32);
        $cloud->shouldReceive('upload')->once()->andReturn($url);
        $cloud->shouldReceive('upload')->once()->andThrow(ValidationException::withMessages(['images' => 'failed']));
        $cloud->shouldReceive('discard')->once()->with($url);
        $this->actingAs(User::factory()->create()->refresh())->postJson('/api/v1/posts', [
            'type' => 'chat', 'content' => 'Partial', 'images' => [$this->image(), $this->image()],
        ])->assertUnprocessable();
        $this->assertSame($count, Post::count());
    }

    public function test_read_uses_authenticated_cloudinary_delivery(): void
    {
        config(['services.cloudinary.url' => 'cloudinary://key:secret@demo']);
        Http::preventStrayRequests();
        Http::fake(['https://res.cloudinary.com/demo/image/authenticated/s--*/v1/scholink/feed/abc*' =>
            Http::response('sample', 200, ['Content-Type' => 'image/png'])]);
        $this->assertSame('sample', app(FeedImages::class)->read('abc'));
    }

    public function test_migration_checks_bytes_and_preserves_original(): void
    {
        Storage::fake('local');
        // Isolate this fixture from any real rows within the test transaction.
        $post = Post::create(['user_id' => User::factory()->create()->id, 'post_type' => 'chat', 'content' => 'Test']);
        $file = str_repeat('b', 40).'.png';
        $upload = $this->image();
        $bytes = file_get_contents($upload->getRealPath());
        Storage::disk('local')->put('feed/'.$file, $bytes);
        $url = FeedImages::PREFIX.str_repeat('d', 32);
        $old = '/api/v1/media/'.$file;
        $image = $post->images()->create(['image_url' => $old]);
        $cloud = $this->mock(FeedImages::class);
        $cloud->shouldReceive('upload')->twice()->andReturn($url);
        $cloud->shouldReceive('read')->twice()->andReturn('bad', $bytes);
        $cloud->shouldReceive('discard')->once()->with($url);
        $this->artisan('feed:cloudinary', ['--image' => $image->id])->assertFailed();
        $this->assertSame($old, $image->refresh()->image_url);
        $this->artisan('feed:cloudinary', ['--image' => $image->id])->assertSuccessful();
        $this->assertSame($url, $image->refresh()->image_url);
        Storage::disk('local')->assertExists('feed/'.$file);
    }
}
