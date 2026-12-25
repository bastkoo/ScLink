<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Services\ClubAwards;
use App\Services\PetCare;
use App\Services\SocialActivity;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ClubSeasonTest extends TestCase
{
    use DatabaseTransactions;

    private function club(User $u): int
    {
        $id = DB::table('clubs')->insertGetId(['name' => 'test'.$u->id, 'description' => '', 'approval' => false]);
        DB::table('club_members')->insert(['club_id' => $id, 'user_id' => $u->id, 'seat' => 1]);

        return $id;
    }

    public function test_year_end()
    {
        $year = ClubAwards::year();
        DB::table('club_settings')->update(['next_year' => $year, 'beans' => '[223,150,100,80,50]', 'rewards_sch' => '[125,70,0,50,50]']);
        $users = User::factory()->count(21)->create();
        foreach ($users as $i => $u) {
            $id = $this->club($u);
            DB::table('club_points')->insert(['club_id' => $id, 'user_id' => $u->id, 'amount' => 10000000 - $i, 'kind' => 'gift']);
        }
        $this->travelTo(now()->setDate($year + 1, 1, 1));
        ClubAwards::settle();
        ClubAwards::settle();
        foreach ([0 => [223, 125], 1 => [150, 70], 2 => [100, 0], 3 => [80, 50], 9 => [80, 50], 10 => [50, 50], 19 => [50, 50], 20 => [0, 0]] as $i => [$beans,$sch]) {
            $this->assertEquals($beans, PetCare::balance($users[$i]->id));
            $this->assertEquals($sch, PetCare::sch($users[$i]->id));
        }
        $this->getJson('/api/v1/profiles/'.$users[0]->id)->assertJsonPath('club_years', [$year]);
        $this->getJson('/api/v1/profiles/'.$users[1]->id)->assertJsonPath('club_years', []);
    }

    public function test_device_and_like_limits(): void
    {
        [$author,$a,$b,$admin,$ctv,$manager] = User::factory()->count(6)->create()->map->refresh();
        $club = $this->club($author);
        foreach ([[$admin, 'admin'], [$ctv, 'ctv'], [$manager, 'manager']] as [$user,$role]) {
            Role::firstOrCreate(['name' => $role])->users()->attach($user, ['assigned_at' => now()]);
        }
        DB::table('club_members')->insert(['club_id' => $club, 'user_id' => $admin->id, 'seat' => 2]);
        $this->withCredentials()->withCookie('sch_device', 'test-device');
        $like = function ($actor) use ($author) {
            $post = $author->posts()->create(['post_type' => 'chat', 'content' => 'test']);
            $url = "/api/v1/posts/$post->id/like";
            $this->actingAs($actor)->putJson($url)->assertOk();

            return $url;
        };
        $like($admin);
        $this->assertEquals(0, DB::table('club_points')->where('club_id', $club)->sum('amount'));
        $this->assertEquals(10, PetCare::sch($author->id));
        for ($i = 0; $i < 12; $i++) {
            $url = $like($i % 2 ? $a : $b);
        }
        $this->deleteJson($url)->assertOk();
        $this->putJson($url)->assertOk();
        $this->assertEquals(10, PetCare::balance($author->id));
        $this->assertEquals(13, SocialActivity::hearts($author->id));
        $like($ctv);
        $like($manager);
        $this->assertEquals(21, PetCare::sch($author->id));
        $this->assertEquals(20, PetCare::balance($author->id));
        $this->assertEquals(10, DB::table('club_points')->where('club_id', $club)->sum('amount'));
        $this->travel(1)->day();
        $url = $like($a);
        $this->deleteJson($url)->assertOk();
        $this->assertEquals(11, DB::table('club_points')->where('club_id', $club)->sum('amount'));
        $this->assertEquals(21, PetCare::balance($author->id));
    }

    public function test_chat()
    {
        [$owner,$guest,$other] = User::factory()->count(3)->create()->map->refresh();
        $id = $this->club($owner);
        $base = '/api/v1/me';
        $path = "$base/club-chat/$id";
        $this->actingAs($owner)->getJson("$base/chats")->assertJsonPath('0.club_id', $id);
        $this->postJson($path, ['content' => 'before'])->assertCreated();
        DB::table('club_members')->insert(['club_id' => $id, 'user_id' => $guest->id, 'seat' => 2]);
        $this->postJson($path, ['content' => 'hey'])->assertCreated();
        $this->actingAs($other)->getJson($path)->assertForbidden();
        $this->postJson($path, ['content' => 'no'])->assertForbidden();
        $this->actingAs($guest)->getJson("$base/inbox")->assertJsonPath('unread', 1);
        $mid = $this->getJson($path)->assertJsonCount(1, 'items')->json('items.0.id');
        $this->postJson("$path/read", ['message' => $mid])->assertOk();
        $this->getJson("$base/inbox")->assertJsonPath('unread', 0);
        $this->postJson($path, ['content' => 'hi'])->assertCreated();
        $this->actingAs($owner)->getJson($path)->assertJsonFragment(['chat_read' => $mid]);
        DB::table('club_members')->where('user_id', $guest->id)->delete();
        $this->actingAs($guest)->getJson($path)->assertForbidden();
    }
}
