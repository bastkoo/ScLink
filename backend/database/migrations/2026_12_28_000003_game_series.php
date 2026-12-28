<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE board_games ALTER COLUMN message_id DROP NOT NULL,
            ADD COLUMN host_score integer NOT NULL DEFAULT 0,
            ADD COLUMN guest_score integer NOT NULL DEFAULT 0,
            ADD COLUMN round_no integer NOT NULL DEFAULT 1');
        DB::statement("CREATE TABLE board_queue (
            user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            kind varchar(8) NOT NULL CHECK(kind IN ('chess','caro')),
            expires bigint NOT NULL
        )");
        DB::statement('CREATE INDEX board_queue_pool ON board_queue(kind,expires)');
    }

    public function down(): void
    {
        DB::statement('DROP TABLE board_queue');
        DB::statement('ALTER TABLE board_games DROP COLUMN host_score, DROP COLUMN guest_score, DROP COLUMN round_no');
    }
};
