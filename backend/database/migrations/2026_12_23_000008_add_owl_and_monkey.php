<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const LABELS = [
        'cat' => ['Mèo', 'Mèo mướp mật ong'],
        'dog' => ['Chó', 'Cún tai caramel'],
        'hamster' => ['Chuột hamster', 'Hamster má bánh bao'],
        'capybara' => ['Capybara', 'Capybara hạt dẻ'],
    ];

    private const NEW_PETS = ['owl' => 'Cú mèo mắt sao', 'monkey' => 'Khỉ con mê chuối'];

    public function up(): void
    {
        foreach (self::LABELS as $species => [$name, $label]) {
            DB::table('pets')->where(compact('species', 'name'))->update(['name' => $label]);
        }
        foreach (self::NEW_PETS as $species => $name) {
            DB::table('pets')->insert(compact('species', 'name') + ['created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        foreach (self::NEW_PETS as $species => $name) {
            DB::table('pets')->where(compact('species', 'name'))->delete();
        }
        foreach (self::LABELS as $species => [$label, $name]) {
            DB::table('pets')->where(compact('species', 'name'))->update(['name' => $label]);
        }
    }
};
