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
        $this->postJson($prefix.'login', $data)->assertOk();
        $this->assertAuthenticatedAs($user);
        $this->postJson($prefix.'logout');
        $user->status = 'locked';
        $user->save();
        $this->postJson($prefix.'login', $data)->assertUnprocessable();
        $this->assertGuest();
    }
}
