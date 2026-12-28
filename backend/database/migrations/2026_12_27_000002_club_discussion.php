<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE club_posts ADD COLUMN deleted_at timestamp, ADD COLUMN edited_at timestamp');
        DB::statement('CREATE TABLE club_comments (
            id bigserial PRIMARY KEY,
            post_id bigint NOT NULL REFERENCES club_posts(id) ON DELETE CASCADE,
            user_id bigint NOT NULL REFERENCES users(id),
            content text NOT NULL,
            created_at timestamp NOT NULL DEFAULT now()
        )');
        DB::statement('CREATE INDEX club_comments_post ON club_comments(post_id, id)');
    }

    public function down(): void
    {
        DB::statement('DROP TABLE club_comments');
        DB::statement('ALTER TABLE club_posts DROP COLUMN deleted_at, DROP COLUMN edited_at');
    }
};
