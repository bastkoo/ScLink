<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("CREATE TABLE wolf_rooms (
            id bigserial PRIMARY KEY,
            host_id bigint NOT NULL REFERENCES users(id),
            club_id bigint REFERENCES clubs(id) ON DELETE CASCADE,
            phase varchar(16) NOT NULL DEFAULT 'lobby',
            state jsonb NOT NULL,
            updated_at timestamp NOT NULL DEFAULT now()
        )");
        DB::statement('CREATE TABLE wolf_seats (
            user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            room_id bigint NOT NULL REFERENCES wolf_rooms(id) ON DELETE CASCADE
        )');
        DB::statement('CREATE INDEX wolf_seats_room ON wolf_seats(room_id)');
        DB::statement('ALTER TABLE club_messages ADD COLUMN wolf_id bigint REFERENCES wolf_rooms(id) ON DELETE SET NULL');
    }
    public function down(): void
    {
        DB::statement('ALTER TABLE club_messages DROP COLUMN wolf_id');
        DB::statement('DROP TABLE wolf_seats,wolf_rooms');
    }
};
