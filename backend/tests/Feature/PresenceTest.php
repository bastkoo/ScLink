<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class PresenceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_presence_requires_an_active_session(): void
    {
        $url = '/api/v1/me/presence?ids=0';
        $this->getJson($url)->assertUnauthorized();
        $this->actingAs(User::factory()->create(['status' => 'locked']))->getJson($url)->assertForbidden();
    }

    public function test_presence_is_private_and_bounded(): void
    {
        $this->actingAs(User::factory()->create()->refresh());
        $url = '/api/v1/me/presence?ids=';
        $this->getJson($url.'0,1')->assertOk()->assertExactJson([])->assertHeader('Cache-Control', 'no-store, private');
        foreach (['-1', '1,,3', 'abc', str_repeat('1,', 100).'1'] as $ids) {
            $this->getJson($url.$ids)->assertUnprocessable();
        }
    }
}
