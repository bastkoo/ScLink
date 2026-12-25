<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
 ALTER TABLE post_comments ADD deleted_at timestamp;
 ALTER TABLE users ADD warning_count int NOT NULL DEFAULT 0 CHECK(warning_count>=0);
 CREATE TABLE content_reports(
 id bigserial PRIMARY KEY,
 post_id bigint NOT NULL REFERENCES posts(id),
 comment_id bigint REFERENCES post_comments(id),
 reporter_id bigint REFERENCES users(id),
 guest_id varchar(64),
 author_id bigint REFERENCES users(id),
 reason varchar(1000) NOT NULL,
 content text NOT NULL,
 title text,
 images jsonb NOT NULL,
 created_at timestamp NOT NULL,
 decision varchar(16) CHECK(decision IN ('valid','warn','removed','duplicate')),
 reviewed_by bigint REFERENCES users(id),
 reviewed_at timestamp,
 warning_number int,
 CHECK((reporter_id IS NULL) <> (guest_id IS NULL))
 );
 CREATE UNIQUE INDEX open_reports ON content_reports(post_id,coalesce(comment_id,0),coalesce(reporter_id::text,guest_id)) WHERE decision IS NULL;
 CREATE INDEX pending_reports ON content_reports(id DESC) WHERE decision IS NULL;
 CREATE INDEX author_warnings ON content_reports(author_id) WHERE decision='warn';
 SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE content_reports; ALTER TABLE post_comments DROP deleted_at; ALTER TABLE users DROP warning_count;');
    }
};
