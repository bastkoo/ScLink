<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
 CREATE TABLE feed_reads (
 user_id bigint REFERENCES users(id) ON DELETE CASCADE,
 post_id bigint REFERENCES posts(id) ON DELETE CASCADE,
 first_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,post_id)
 );
 CREATE INDEX feed_reads_post ON feed_reads(post_id);
 CREATE INDEX published_board ON posts(id DESC) WHERE status='published' AND post_type IN ('chat','confession');
 SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE feed_reads; DROP INDEX published_board;');
    }
};
