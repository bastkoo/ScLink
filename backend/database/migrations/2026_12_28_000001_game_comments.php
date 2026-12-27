<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE TABLE game_comments (
            id bigserial PRIMARY KEY,
            game_id bigint NOT NULL REFERENCES board_games(id) ON DELETE CASCADE,
            user_id bigint NOT NULL REFERENCES users(id),
            content varchar(600) NOT NULL,
            created_at timestamptz NOT NULL DEFAULT clock_timestamp()
        )');
        DB::statement('CREATE INDEX game_comments_game_id ON game_comments(game_id,id DESC)');
    }

    public function down(): void
    {
        DB::statement('DROP TABLE game_comments');
    }
};
