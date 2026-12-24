<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE TABLE cup_gifts (
            id bigserial PRIMARY KEY,
            user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            season varchar(24) NOT NULL,
            trophy smallint NOT NULL CHECK (trophy BETWEEN 1 AND 10),
            title varchar(120) NOT NULL,
            created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id,season,trophy)
        )');
        DB::statement('ALTER TABLE cup_entries ADD COLUMN top_one boolean NOT NULL DEFAULT false');
        DB::statement('CREATE UNIQUE INDEX cup_one_leader ON cup_entries(room_id) WHERE top_one');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE cup_entries DROP COLUMN top_one');
        DB::statement('DROP TABLE cup_gifts');
    }
};
