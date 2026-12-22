<?php

namespace App\Console\Commands;

use App\Models\PostImage;
use App\Services\FeedImages;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Throwable;

class MigrateFeedImages extends Command
{
    protected $signature = 'feed:cloudinary {--dry-run} {--image=}';

    protected $description = 'Copy local post images to Cloudinary and verify delivery before switching each URL';

    public function handle(FeedImages $cloud): int
    {
        $done = $failed = 0;
        $images = PostImage::where('image_url', 'like', '/api/v1/media/%')
            ->where('image_url', 'not like', FeedImages::PREFIX.'%')
            ->when($this->option('image'), fn ($q, $id) => $q->whereKey($id))->lazyById();

        foreach ($images as $image) {
            $url = null;
            try {
                $name = basename($image->image_url);
                if (! preg_match('/^[a-zA-Z0-9]{40}\.(jpe?g|png|webp)$/D', $name)) {
                    throw new \RuntimeException();
                }
                $path = Storage::disk('local')->path('feed/'.$name);
                if (! is_file($path)) {
                    throw new \RuntimeException();
                }
                if (! $this->option('dry-run')) {
                    $url = $cloud->upload($path);
                    $bytes = $cloud->read(basename($url));
                    if (! hash_equals(hash_file('sha256', $path), hash('sha256', $bytes))) {
                        throw new \RuntimeException();
                    }
                    $updated = PostImage::whereKey($image->id)->where('image_url', $image->image_url)
                        ->update(['image_url' => $url]);
                    if (! $updated) {
                        throw new \RuntimeException();
                    }
                }
                $done++;
            } catch (Throwable $e) {
                if ($url) {
                    $cloud->discard($url);
                }
                $this->error("Image {$image->id} unchanged. Check local file, Cloudinary and network.");
                $failed++;
            }
        }

        $this->info(($this->option('dry-run') ? 'Ready' : 'Migrated').": $done. Failed: $failed.");

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
