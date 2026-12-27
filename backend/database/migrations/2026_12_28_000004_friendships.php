<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE TABLE friendships (
            id bigserial PRIMARY KEY,
            sender_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recipient_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at timestamp NOT NULL,
            accepted_at timestamp,
            CHECK(sender_id <> recipient_id)
        )');
        DB::statement('CREATE UNIQUE INDEX friendship_pair ON friendships(least(sender_id,recipient_id),greatest(sender_id,recipient_id))');
        DB::statement('CREATE INDEX friendship_sender ON friendships(sender_id,accepted_at)');
        DB::statement('CREATE INDEX friendship_recipient ON friendships(recipient_id,accepted_at)');
    }

    public function down(): void
    {
        DB::statement('DROP TABLE friendships');
    }
};
