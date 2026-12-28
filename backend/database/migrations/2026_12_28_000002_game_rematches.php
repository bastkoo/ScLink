<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE board_games
            ADD COLUMN ready_by bigint REFERENCES users(id),
            ADD COLUMN ready_until bigint,
            ADD COLUMN next_id bigint REFERENCES board_games(id) ON DELETE SET NULL');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE board_games DROP COLUMN ready_by, DROP COLUMN ready_until, DROP COLUMN next_id');
    }
};
