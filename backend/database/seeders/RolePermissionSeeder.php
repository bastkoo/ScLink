<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = Permission::pluck('id', 'name');
        $grants = [
            'student' => [],
            'moderator' => ['posts.moderate'],
            'competition_creator' => ['competition.create', 'competition.manage'],
            'sch_manager' => ['points.sch.grant', 'posts.moderate'],
            'admin' => ['competition.manage', 'posts.moderate', 'users.lock'],
            'super_admin' => $permissions->keys()->all(),
        ];

        foreach ($grants as $role => $names) {
            Role::where('name', $role)->firstOrFail()->permissions()
                ->syncWithoutDetaching(array_map(fn ($name) => $permissions[$name], $names));
        }
    }
}
