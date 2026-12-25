<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
 UPDATE like_rewards r SET day=(l.created_at + interval '7 hours')::date
 FROM post_likes l WHERE r.day IS NULL AND r.kind='post' AND l.post_id=r.target AND l.user_id=r.actor;
 UPDATE like_rewards r SET day=(l.created_at + interval '7 hours')::date
 FROM comment_likes l WHERE r.day IS NULL AND r.kind='comment' AND l.comment_id=r.target AND l.user_id=r.actor;
 CREATE INDEX like_month_rank ON like_rewards(day,recipient);
 SQL);
    }

    public function down(): void
    {
        DB::statement('DROP INDEX like_month_rank');
    }
};
