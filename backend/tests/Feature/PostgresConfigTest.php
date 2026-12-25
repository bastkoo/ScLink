<?php

namespace Tests\Feature;

use Illuminate\Database\ConfigurationUrlParser;
use Tests\TestCase;

class PostgresConfigTest extends TestCase
{
    public function test_named_prepares_follow_effective_postgres_host_and_override(): void
    {
        if (! defined('PDO::PGSQL_ATTR_DISABLE_PREPARES')) {
            $this->markTestSkipped('Requires pdo_pgsql');
        }

        $original = $_SERVER;
        $environment = $_ENV;
        $override = getenv('DB_DISABLE_PREPARES');
        try {
            $_SERVER['DB_HOST'] = 'ep-test-pooler.region.aws.neon.tech';
            $_SERVER['DB_URL'] = '';
            putenv('DB_DISABLE_PREPARES');
            unset($_SERVER['DB_DISABLE_PREPARES'], $_ENV['DB_DISABLE_PREPARES']);
            $disabled = static function (): bool {
                $config = (require config_path('database.php'))['connections']['pgsql'];
                $parsed = (new ConfigurationUrlParser)->parseConfiguration($config);

                return $parsed['options'][\PDO::PGSQL_ATTR_DISABLE_PREPARES] ?? false;
            };

            $this->assertTrue($disabled());
            $_SERVER['DB_URL'] = 'postgresql://localhost/test';
            $this->assertFalse($disabled());
            $_SERVER['DB_HOST'] = 'localhost';
            $_SERVER['DB_URL'] = 'postgresql://ep-test-pooler.region.aws.neon.tech/test';
            $this->assertTrue($disabled());
            $_SERVER['DB_DISABLE_PREPARES'] = 'false';
            $this->assertFalse($disabled());
        } finally {
            $_SERVER = $original;
            $_ENV = $environment;
            if ($override !== false) {
                putenv('DB_DISABLE_PREPARES='.$override);
            }
        }
    }
}
