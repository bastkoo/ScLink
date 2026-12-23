<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SessionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_account_lifecycle(): void
    {
        $prefix = '/api/v1/auth/';
        $name = 'test_'.bin2hex(random_bytes(6));
        $data = ['username' => $name, 'email' => $name.'@example.org', 'password' => 'Example123'];
        $this->postJson($prefix.'register', $data)->assertUnprocessable();
        $data['password_confirmation'] = $data['password'];
        $this->postJson($prefix.'register', $data)->assertCreated()->assertJsonPath('user.username', $name);
        $user = User::whereUsername($name)->firstOrFail();
        $this->assertTrue(Hash::check($data['password'], $user->password));
        $this->assertAuthenticatedAs($user);
        $this->postJson($prefix.'logout')->assertJsonPath('user', null);
        $this->postJson($prefix.'register', $data)->assertUnprocessable();
        $this->postJson($prefix.'login', ['password' => 'wrong'] + $data)->assertUnprocessable();
        $this->postJson($prefix.'login', ['login' => $name, 'password' => $data['password']])->assertOk();
        $this->postJson($prefix.'logout');
        $this->postJson($prefix.'login', $data)->assertOk();
        $this->assertAuthenticatedAs($user);
        $this->postJson($prefix.'logout');
        $user->status = 'locked';
        $user->save();
        $this->postJson($prefix.'login', $data)->assertUnprocessable();
        $this->assertGuest();
    }

    public function test_home_shows_only_the_current_users_profile_and_title(): void
    {
        $url = '/api/v1/auth/session?home=1';
        $this->getJson($url)->assertJsonPath('user', null);
        $user = User::factory()->create()->refresh();
        $user->profile()->create(['full_name' => 'Minh Anh']);
        $user->points()->create(['sch_points' => 42, 'star_points' => 7]);
        $badge = \App\Models\Badge::create(['name' => 'Chăm chỉ', 'badge_type' => 'streak']);
        $user->badges()->attach($badge, ['earned_at' => now(), 'is_displayed' => true]);
        $this->actingAs($user)->getJson($url)->assertOk()
            ->assertJsonPath('user.name', 'Minh Anh')->assertJsonPath('user.title', 'Chăm chỉ')
            ->assertJsonPath('user.sch', 42)->assertJsonPath('user.stars', 7)
            ->assertJsonMissingPath('user.email')->assertJsonMissingPath('user.password');
        $this->getJson('/api/v1/auth/session')->assertJsonMissingPath('user.title');
    }
}
