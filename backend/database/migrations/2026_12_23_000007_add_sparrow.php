<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('pets')->insert([
            'name' => 'Chim sẻ má hồng', 'species' => 'sparrow',
            'level_two' => 200, 'level_three' => 500,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('pets')->where('species', 'sparrow')->where('name', 'Chim sẻ má hồng')->delete();
    }
};
