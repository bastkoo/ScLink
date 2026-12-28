<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE board_games
            ADD COLUMN minutes smallint NOT NULL DEFAULT 10 CHECK(minutes IN (3,5,10,15,30)),
            ADD COLUMN host_ms integer NOT NULL DEFAULT 600000,
            ADD COLUMN guest_ms integer NOT NULL DEFAULT 600000,
            ADD COLUMN deadline_ms bigint,
            ADD COLUMN timed_out boolean NOT NULL DEFAULT false');
        DB::statement('ALTER TABLE board_queue ADD COLUMN minutes smallint NOT NULL DEFAULT 10 CHECK(minutes IN (3,5,10,15,30))');
        DB::statement('CREATE INDEX board_deadline ON board_games(deadline_ms) WHERE deadline_ms IS NOT NULL');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE board_games DROP COLUMN minutes, DROP COLUMN host_ms,
            DROP COLUMN guest_ms, DROP COLUMN deadline_ms, DROP COLUMN timed_out');
        DB::statement('ALTER TABLE board_queue DROP COLUMN minutes');
    }
};
