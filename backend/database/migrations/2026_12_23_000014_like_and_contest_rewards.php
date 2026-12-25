<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
 CREATE TABLE like_rewards(
 id bigserial PRIMARY KEY, actor bigint NOT NULL, recipient bigint NOT NULL,
 kind varchar(7) NOT NULL CHECK(kind in ('post','comment')), target bigint NOT NULL,
 day date, device varchar(64), club_id bigint, points int NOT NULL DEFAULT 0 CHECK(points BETWEEN 0 AND 10),
 ordinary boolean NOT NULL DEFAULT false, beans int NOT NULL DEFAULT 0, sch int NOT NULL DEFAULT 0,
 UNIQUE(actor,kind,target));
 CREATE INDEX like_recipient ON like_rewards(recipient,day);
 CREATE INDEX like_device ON like_rewards(club_id,day,device) WHERE points>0;
 INSERT INTO like_rewards(actor,recipient,kind,target)
 SELECT l.user_id,p.user_id,'post',p.id FROM post_likes l JOIN posts p ON p.id=l.post_id WHERE l.user_id<>p.user_id
 UNION ALL SELECT l.user_id,c.user_id,'comment',c.id FROM comment_likes l JOIN post_comments c ON c.id=l.comment_id WHERE l.user_id<>c.user_id;
 DROP TRIGGER club_heart ON comment_likes;
 ALTER TABLE club_points DROP CONSTRAINT club_points_like_id_fkey;
 ALTER TABLE club_points ADD CONSTRAINT club_points_like_id_fkey FOREIGN KEY(like_id) REFERENCES comment_likes ON DELETE SET NULL;
 DROP TRIGGER club_sch ON user_points;
 CREATE TRIGGER club_sch AFTER INSERT OR UPDATE OF sch_points ON user_points FOR EACH ROW
 WHEN (current_setting('scholink.like_reward',true) IS DISTINCT FROM 'on') EXECUTE FUNCTION club_sch_credit();
 ALTER TABLE competitions ADD prizes jsonb, ADD prizes_paid_at timestamp;
 SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
 ALTER TABLE competitions DROP prizes,DROP prizes_paid_at;
 DROP TRIGGER club_sch ON user_points;
 CREATE TRIGGER club_sch AFTER INSERT OR UPDATE OF sch_points ON user_points FOR EACH ROW EXECUTE FUNCTION club_sch_credit();
 ALTER TABLE club_points DROP CONSTRAINT club_points_like_id_fkey;
 ALTER TABLE club_points ADD CONSTRAINT club_points_like_id_fkey FOREIGN KEY(like_id) REFERENCES comment_likes ON DELETE CASCADE;
 CREATE TRIGGER club_heart AFTER INSERT ON comment_likes FOR EACH ROW EXECUTE FUNCTION club_heart_credit();
 DROP TABLE like_rewards;
 SQL);
    }
};
