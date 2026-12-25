<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class WriteApiTest extends TestCase
{
    use DatabaseTransactions;

    public function test_root_can_assign_two_roles_in_one_request(): void
    {
        $root = User::factory()->create()->refresh();
        $target = User::factory()->create()->refresh();
        $role = Role::firstOrCreate(['name' => 'super_admin']);
        $student = Role::firstOrCreate(['name' => 'student']);
        $role->users()->attach($root, ['assigned_at' => now()]);
        $this->actingAs($root)->postJson("/api/v1/admin/accounts/$target->id", [
            'status' => 'active', 'roles' => [$student->id, $role->id],
        ])->assertOk();
        foreach ([$student, $role] as $assigned) {
            $this->assertDatabaseHas('user_roles', [
                'user_id' => $target->id, 'role_id' => $assigned->id, 'assigned_by' => $root->id,
            ]);
        }
    }

    public function test_api_failure_has_safe_reference(): void
    {
        config(['app.debug' => false]);
        Route::post('/api/v1/test-error', fn () => throw new \RuntimeException('private-test-data'));
        $response = $this->postJson('/api/v1/test-error')->assertStatus(500);
        $this->assertMatchesRegularExpression('/^[a-f0-9]{12}$/', $response->headers->get('X-Request-Id') ?? '');
        $response->assertDontSee('private-test-data');
    }
}
