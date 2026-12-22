<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use PDOException;
use Tests\TestCase;

class HealthTest extends TestCase
{
    public function test_database_available(): void
    {
        DB::shouldReceive('selectOne')->once()->with('select 1')->andReturn((object) []);
        $this->getJson('/api/v1/health')->assertOk()->assertExactJson(['database' => 'ok']);
    }

    public function test_database_unavailable(): void
    {
        DB::shouldReceive('selectOne')->once()->andThrow(new PDOException('private'));
        $this->getJson('/api/v1/health')->assertStatus(503)->assertExactJson(['database' => 'unavailable']);
    }
}
