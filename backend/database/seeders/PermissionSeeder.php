<?php

namespace Database\Seeders;

use App\Models\Permission;
use Illuminate\Database\Seeder;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([
            'competition.create',
            'competition.manage',
            'points.sch.grant',
            'posts.moderate',
            'users.lock',
        ] as $name) {
            Permission::firstOrCreate(['name' => $name]);
        }
    }
}
