<?php

namespace Database\Seeders;

use App\Models\Badge;
use Illuminate\Database\Seeder;

class BadgeSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([
            ['Người mới', 'streak', 1],
            ['Chăm chỉ', 'streak', 7],
            ['Kiên trì', 'streak', 30],
            ['Bền bỉ', 'streak', 100],
            ['Nhà vô địch', 'competition', null],
        ] as [$name, $type, $value]) {
            Badge::firstOrCreate([
                'name' => $name,
                'badge_type' => $type,
                'condition_value' => $value,
            ]);
        }
    }
}
