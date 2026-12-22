<?php

namespace App\Services;

use Cloudinary\Cloudinary;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class FeedImages
{
    public const PREFIX = '/api/v1/media/cloud/';

    private const FOLDER = 'scholink/feed/';

    private function client(): Cloudinary
    {
        $url = config('services.cloudinary.url');
        if (! is_string($url) || ! preg_match('~^cloudinary://[^:]+:[^@]+@[a-zA-Z0-9_-]+$~D', $url)) {
            throw ValidationException::withMessages(['images' => 'Máy chủ chưa cấu hình Cloudinary.']);
        }

        return new Cloudinary($url);
    }

    public function upload(string $path): string
    {
        $client = $this->client();
        $key = str_replace('-', '', (string) Str::uuid());
        try {
            $result = $client->uploadApi()->upload($path, [
                'type' => 'authenticated',
                'resource_type' => 'image',
                'public_id' => self::FOLDER.$key,
                'overwrite' => false,
            ]);
            if (($result['public_id'] ?? null) !== self::FOLDER.$key || ($result['type'] ?? null) !== 'authenticated') {
                throw new RuntimeException('Unexpected Cloudinary upload response');
            }

            return self::PREFIX.$key;
        } catch (Throwable $e) {
            Log::warning('Cloudinary upload failed', ['key' => $key, 'exception' => $e::class]);
            throw ValidationException::withMessages(['images' => 'Không thể tải ảnh lên Cloudinary. Hãy thử lại.']);
        }
    }

    public function read(string $key, bool $thumb = false): string
    {
        $image = $this->client()->image(self::FOLDER.$key)->deliveryType('authenticated')->signUrl();
        if ($thumb) {
            $image->resize(\Cloudinary\Transformation\Resize::fill()->width(192)->height(192));
        }
        $url = $image->toUrl();
        $response = Http::timeout(20)->connectTimeout(5)->get((string) $url);
        if (! $response->successful() || ! str_starts_with($response->header('Content-Type') ?? '', 'image/')) {
            throw new RuntimeException('Cloudinary image unavailable');
        }

        return $response->body();
    }

    public function discard(string $url): void
    {
        $key = Str::after($url, self::PREFIX);
        if (! str_starts_with($url, self::PREFIX) || ! preg_match('/^[a-f0-9]{32}$/D', $key)) {
            return;
        }
        try {
            $this->client()->uploadApi()->destroy(self::FOLDER.$key, [
                'type' => 'authenticated', 'resource_type' => 'image', 'invalidate' => true,
            ]);
        } catch (Throwable $e) {
            Log::warning('Cloudinary rollback failed', ['key' => $key, 'exception' => $e::class]);
        }
    }
}
