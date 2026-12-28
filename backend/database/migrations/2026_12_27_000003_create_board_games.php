<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("CREATE TABLE board_games (
            id bigserial PRIMARY KEY,
            message_id bigint UNIQUE NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
            host_id bigint NOT NULL REFERENCES users(id),
            guest_id bigint NOT NULL REFERENCES users(id),
            kind varchar(8) NOT NULL CHECK(kind IN ('chess','caro')),
            status varchar(10) NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','playing','declined','cancelled','won','draw')),
            moves jsonb NOT NULL DEFAULT '[]',
            winner_id bigint REFERENCES users(id),
            updated_at timestamp NOT NULL DEFAULT now(),
            CHECK(host_id <> guest_id)
        )");
        DB::statement("CREATE UNIQUE INDEX board_pair ON board_games(least(host_id,guest_id),greatest(host_id,guest_id),kind) WHERE status IN ('waiting','playing')");
        foreach (['host_id', 'guest_id'] as $player) {
            DB::statement("CREATE INDEX board_games_$player ON board_games($player,updated_at DESC)");
        }
    }

    public function down(): void
    {
        DB::statement('DROP TABLE board_games');
    }
};
