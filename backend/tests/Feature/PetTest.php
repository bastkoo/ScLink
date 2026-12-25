<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Services\PetCare;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class PetTest extends TestCase
{
    use DatabaseTransactions;

    public function test_adoption_growth_and_visibility(): void
    {
        $url = '/api/v1/me/pet';
        $this->getJson($url)->assertUnauthorized();
        $user = User::factory()->create()->refresh();
        $cat = DB::table('pets')->where('species', 'cat')->value('id');
        $this->actingAs($user)->getJson($url)->assertJsonPath('beans', 0)->assertJsonPath('sch', 0)->assertJsonFragment(['species' => 'cat']);
        $adopt = ['action' => 'adopt', 'pet_id' => $cat];
        $this->postJson($url, $adopt)->assertUnprocessable();
        DB::table('user_points')->updateOrInsert(['user_id' => $user->id], ['sch_points' => 1000, 'updated_at' => now()]);
        $this->getJson($url)->assertJsonFragment(['species' => 'capybara'])->assertJsonFragment(['species' => 'sparrow'])
            ->assertJsonFragment(['species' => 'owl'])->assertJsonFragment(['species' => 'monkey']);
        $this->postJson($url, $adopt)->assertOk()->assertJsonPath('pet.level', 1);
        $this->postJson($url, $adopt)->assertConflict();
        $this->assertSame(0, PetCare::sch($user->id));
        $dog = DB::table('pets')->where('species', 'dog')->value('id');
        $buy = ['action' => 'adopt', 'pet_id' => $dog];
        $this->postJson($url, $buy)->assertUnprocessable();
        $this->postJson($url, ['action' => 'select', 'pet_id' => $dog])->assertConflict();
        DB::table('user_points')->where('user_id', $user->id)->increment('sch_points', 2000);
        $this->postJson($url, $buy)->assertJsonCount(2, 'owned')->assertJsonPath('sch', 1000)->assertJsonPath('pet.id', $cat);
        $this->postJson($url, $buy)->assertConflict();
        $this->assertSame(1000, PetCare::sch($user->id));
        $this->assertDatabaseHas('point_transactions', ['user_id' => $user->id, 'transaction_type' => 'deduct', 'reference_id' => $dog, 'balance_after' => 1000]);
        $request = ['pet_id' => $cat, 'action' => 'feed', 'amount' => 200, 'token' => (string) Str::uuid()];
        $this->postJson($url, $request)->assertUnprocessable();
        $this->assertTrue(PetCare::grant($user->id, 10000, 'test'));
        $this->assertFalse(PetCare::grant($user->id, 10000, 'test'));
        $this->postJson($url, $request)->assertOk()->assertJsonPath('pet.level', 2)->assertJsonPath('beans', 9800);
        $this->postJson($url, $request)->assertJsonPath('beans', 9800);
        $this->postJson($url, ['pet_id' => $cat, 'action' => 'feed', 'amount' => 501, 'token' => (string) Str::uuid()])->assertUnprocessable();
        $this->postJson($url, ['pet_id' => $cat, 'action' => 'feed', 'amount' => 500, 'token' => (string) Str::uuid()])->assertJsonPath('pet.level', 3)->assertJsonPath('beans', 9300);
        $this->postJson($url, ['pet_id' => $cat, 'action' => 'feed', 'amount' => 1, 'token' => (string) Str::uuid()])->assertUnprocessable();
        $this->getJson("/api/v1/profiles/$user->id")->assertJsonMissingPath('beans')->assertJsonMissingPath('pet.fed')->assertJsonPath('pet.level', 3);
        $this->postJson($url, ['pet_id' => $cat, 'action' => 'visibility', 'visible' => false])->assertOk();
        $this->getJson("/api/v1/profiles/$user->id")->assertJsonPath('pet', null);
        $this->getJson('/api/v1/me')->assertJsonMissingPath('beans')->assertJsonPath('pet', null);
        $this->getJson($url)->assertJsonPath('pet.visible', false);
        $this->postJson($url, ['action' => 'select', 'pet_id' => $dog])->assertJsonPath('pet.fed', 0);
        $this->assertSame('dog', PetCare::publicPet($user->id)['species']);
        $this->postJson($url, ['action' => 'select', 'pet_id' => $cat])->assertJsonPath('pet.level', 3);
    }

    public function test_manage_pets(): void
    {
        $user = User::factory()->create()->refresh();
        $input = ['name' => 'Test '.Str::random(5), 'level_two' => 50, 'level_three' => 250, 'species' => 'dog'];
        $url = '/api/v1/admin/pets';
        $this->actingAs($user)->postJson($url, $input)->assertForbidden();
        Role::firstOrCreate(['name' => 'admin'])->users()->attach($user, ['assigned_at' => now()]);
        $this->postJson($url, $input)->assertOk();
        $id = DB::table('pets')->where('name', $input['name'])->value('id');
        $this->postJson($url, ['id' => $id, 'level_two' => 0] + $input)->assertUnprocessable();
        $this->postJson($url, ['id' => $id, 'level_three' => 600] + $input)->assertOk();
        $this->getJson('/api/v1/admin')->assertJsonFragment(['level_three' => 600]);
    }
}
