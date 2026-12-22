<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([
            'student',
            'moderator',
            'competition_creator',
            'sch_manager',
            'admin',
            'super_admin',
        ] as $name) {
            Role::firstOrCreate(['name' => $name]);
        }
    }
}
