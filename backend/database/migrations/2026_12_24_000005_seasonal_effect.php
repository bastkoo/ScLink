<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("CREATE TABLE seasonal_effect (
            id smallint PRIMARY KEY CHECK (id = 1),
            effect varchar(12) NOT NULL CHECK (effect IN ('off','sakura','apricot','autumn','snow'))
        )");
        DB::table('seasonal_effect')->insert(['id' => 1, 'effect' => 'off']);
    }

    public function down(): void
    {
        DB::statement('DROP TABLE seasonal_effect');
    }
};
