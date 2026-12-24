<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE competitions ADD COLUMN lobby_audio varchar(128)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE competitions DROP COLUMN lobby_audio');
    }
};
