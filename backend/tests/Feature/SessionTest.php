<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SessionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_registration_identity_and_birthday_anniversaries(): void
    {
        $this->travelTo(now()->setDate(2024, 2, 29)->setTime(8, 0));
        $url = '/api/v1/auth/register';
        $name = 'demo_'.bin2hex(random_bytes(4));
        $data = ['username' => $name, 'email' => $name.'@example.org', 'password' => 'Example123', 'password_confirmation' => 'Example123'];
        $this->postJson($url, $data)->assertJsonValidationErrors(['full_name', 'birthday']);
        $fields = ['full_name' => 'Trần Hoài An'];
        $this->postJson($url, $data + $fields + ['birthday' => '2008-03-12'])->assertCreated();
        $me = '/api/v1/me';
        $this->getJson($me)->assertJsonPath('birthday_locked_until', '2025-02-28')->assertJsonPath('profile.full_name', $fields['full_name']);
        $this->postJson($me, $fields + ['username' => 'other', 'current_password' => 'Example123'])->assertJsonValidationErrors('username');
        $this->postJson($me, $fields + ['birthday' => '2008-03-12'])->assertOk();
        $change = $fields + ['birthday' => '2008-03-13'];
        $this->postJson($me, $change)->assertJsonValidationErrors('birthday');
        $this->travelTo(now()->setDate(2025, 2, 28));
        $this->postJson('/api/v1/auth/login', ['login' => $name, 'password' => $data['password']])->assertOk();
        $this->postJson($me, $change)->assertOk();
        $this->getJson($me)->assertJsonPath('birthday_locked_until', '2026-02-28')->assertJsonPath('username', $name);
        $this->postJson($me, $fields + ['birthday' => null])->assertJsonValidationErrors('birthday');
        $this->travelTo(now()->setDate(2026, 2, 28));
        $this->postJson('/api/v1/auth/login', ['login' => $name, 'password' => $data['password']])->assertOk();
        $this->postJson($me, $fields + ['birthday' => '2008-03-14'])->assertOk();
        $post = $this->postJson('/api/v1/posts', ['type' => 'chat', 'content' => 'Hello'])
            ->assertCreated()->assertJsonPath('author', $fields['full_name'])->json('id');
        $this->postJson("/api/v1/posts/$post/comments", ['content' => 'Reply'])
            ->assertCreated()->assertJsonPath('author', $fields['full_name']);
        $this->getJson("/api/v1/posts/$post/comments")->assertJsonPath('items.0.author', $fields['full_name']);
    }

    public function test_account_lifecycle(): void
    {
        $prefix = '/api/v1/auth/';
        $name = 'test_'.bin2hex(random_bytes(6));
        $data = ['full_name' => 'Nguyễn Minh Anh', 'birthday' => '2008-04-12', 'username' => $name, 'email' => $name.'@example.org', 'password' => 'Example123'];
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
