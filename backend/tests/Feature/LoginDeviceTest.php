<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class LoginDeviceTest extends TestCase
{
    use DatabaseTransactions;

    private function loginDevice(User $user, bool $remember = true)
    {
        return $this->postJson('/api/v1/auth/login', [
            'login' => $user->username, 'password' => 'DeviceTest123', 'remember' => $remember,
        ])->assertOk();
    }

    private function resetBrowser(): void
    {
        Auth::forgetGuards();
        session()->flush();
        app('cookie')->flushQueuedCookies();
    }

    public function test_restores_without_session_and_revokes_all(): void
    {
        $user = User::factory()->create(['password' => 'DeviceTest123']);
        $cookie = $this->loginDevice($user)->getCookie('scholink_remember');
        $this->assertTrue($cookie->isHttpOnly());
        $secret = $cookie->getValue();
        $this->assertDatabaseHas('login_devices', ['user_id' => $user->id, 'token_hash' => hash('sha256', $secret)]);
        $this->resetBrowser();
        $this->travel(90)->days();
        $this->withCookie('scholink_remember', $secret)->get('/api/v1/auth/session')->assertJsonPath('user.username', $user->username);
        $this->getJson('/api/v1/auth/devices')->assertJsonPath('devices.0.current', true)->assertDontSee($secret);
        $this->postJson('/api/v1/auth/devices/all')->assertStatus(423);
        $this->postJson('/api/v1/auth/confirm', ['current_password' => 'DeviceTest123'])->assertOk();
        $this->postJson('/api/v1/auth/devices/all')->assertOk();
        $this->resetBrowser();
        $this->get('/api/v1/auth/session')->assertJsonPath('user', null);
    }

    public function test_expiry_and_password_change(): void
    {
        $user = User::factory()->create(['password' => 'DeviceTest123']);
        $cookie = $this->loginDevice($user)->getCookie('scholink_remember');
        $this->resetBrowser();
        $this->travel(181)->days();
        $this->withCookie('scholink_remember', $cookie->getValue())->get('/api/v1/auth/session')->assertJsonPath('user', null);
        $this->travelBack();
        $this->loginDevice($user, false)->assertCookieExpired('scholink_remember');
        $user->update(['password' => 'ReplacePassword123']);
        $this->assertDatabaseMissing('login_devices', ['user_id' => $user->id]);
        $this->getJson('/api/v1/auth/session')->assertJsonPath('user', null);
    }

    public function test_admin_is_limited_to_twelve_hours(): void
    {
        $user = User::factory()->create(['password' => 'DeviceTest123']);
        Role::firstOrCreate(['name' => 'admin'])->users()->attach($user, ['assigned_at' => now()]);
        $this->loginDevice($user)->assertCookieExpired('scholink_remember');
        $this->travel(16)->minutes();
        $this->postJson('/api/v1/admin/roles')->assertStatus(423);
        $this->travel(13)->hours();
        $this->getJson('/api/v1/auth/session')->assertJsonPath('user', null);
    }

    public function test_remote_logout_is_scoped_and_lock_revokes_devices(): void
    {
        $user = User::factory()->create(['password' => 'DeviceTest123']);
        $this->loginDevice($user);
        $first = session('device_id');
        $this->resetBrowser();
        $this->loginDevice($user);
        $this->postJson('/api/v1/auth/devices/'.$first)->assertOk();
        $this->assertDatabaseMissing('login_devices', ['id' => $first]);
        $this->getJson('/api/v1/auth/devices')->assertJsonCount(1, 'devices');
        $user->status = 'locked';
        $user->save();
        $this->assertFalse(DB::table('login_devices')->where('user_id', $user->id)->exists());
    }
}
