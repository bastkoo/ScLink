<?php

// Run manually with "php tests/cache-smoke.php" from backend.
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Redis;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! $app->environment('local') || config('cache.default') !== 'failover') {
    throw new RuntimeException('Requires local SchoLink failover cache.');
}

$key = 'probe:'.bin2hex(random_bytes(12));
function probe(string $key, string $store): void
{
    try {
        Cache::put($key, $store, 30);
        if (Cache::get($key) !== $store || Cache::store($store)->get($key) !== $store) {
            throw new RuntimeException("Cache probe failed: $store");
        }
        echo "OK: $store", PHP_EOL;
    } finally {
        Cache::forget($key);
    }
}

probe($key, 'redis');
// Redirect only this process to a closed loopback port. Never stop the live server.
$manager = Redis::getFacadeRoot();
$connection = config('database.redis.cache');
config(['database.redis.cache' => array_replace($connection, [
    'url' => null, 'host' => '127.0.0.1', 'port' => 1, 'timeout' => 0.1,
])]);
$app->forgetInstance('redis');
Redis::clearResolvedInstance('redis');
Cache::forgetDriver('redis');
probe($key, 'file');
config(['database.redis.cache' => $connection]);
$app->instance('redis', $manager);
Redis::clearResolvedInstance('redis');
Cache::forgetDriver('redis');
probe($key, 'redis');
