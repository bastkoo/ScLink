<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            CREATE TABLE club_settings (
                id int PRIMARY KEY CHECK(id=1), threshold int NOT NULL CHECK(threshold>=0)
            );
            INSERT INTO club_settings VALUES (1,100);
            CREATE TABLE clubs (
                id bigserial PRIMARY KEY, name varchar(60) NOT NULL,
                logo text NOT NULL, description text NOT NULL, approval boolean NOT NULL,
                created_at timestamp NOT NULL DEFAULT now()
            );
            CREATE UNIQUE INDEX clubs_name_unique ON clubs(lower(name));
            CREATE TABLE club_members (
                user_id bigint PRIMARY KEY REFERENCES users(id), club_id bigint NOT NULL REFERENCES clubs(id),
                seat smallint NOT NULL CHECK(seat BETWEEN 1 AND 15),
                deputy smallint CHECK(deputy IN (1,2) AND seat<>1),
                joined_at timestamp NOT NULL DEFAULT clock_timestamp(),
                UNIQUE(club_id,seat), UNIQUE(club_id,deputy)
            );
            CREATE TABLE club_pending (
                id bigserial PRIMARY KEY, club_id bigint NOT NULL REFERENCES clubs(id),
                user_id bigint NOT NULL REFERENCES users(id), sender_id bigint NOT NULL REFERENCES users(id),
                kind varchar(10) NOT NULL CHECK(kind IN ('invite','request')),
                created_at timestamp NOT NULL DEFAULT clock_timestamp(), UNIQUE(club_id,user_id)
            );
            CREATE INDEX club_pending_recipient ON club_pending(user_id);
            CREATE TABLE club_posts (
                id bigserial PRIMARY KEY, club_id bigint NOT NULL REFERENCES clubs(id),
                user_id bigint NOT NULL REFERENCES users(id), content text NOT NULL,
                created_at timestamp NOT NULL DEFAULT now()
            );
            CREATE INDEX club_posts_order ON club_posts(club_id,id DESC);
            CREATE TABLE club_points (
                id bigserial PRIMARY KEY, club_id bigint NOT NULL REFERENCES clubs(id),
                user_id bigint NOT NULL REFERENCES users(id), amount bigint NOT NULL CHECK(amount>0),
                kind varchar(10) NOT NULL CHECK(kind IN ('heart','sch','gift')),
                like_id bigint UNIQUE REFERENCES comment_likes(id) ON DELETE CASCADE,
                reason text, created_at timestamp NOT NULL DEFAULT clock_timestamp()
            );
            CREATE INDEX club_points_total ON club_points(club_id);
            CREATE FUNCTION club_sch_credit() RETURNS trigger LANGUAGE plpgsql AS $$
            DECLARE delta bigint;
            BEGIN
                delta := NEW.sch_points - CASE WHEN TG_OP='INSERT' THEN 0 ELSE OLD.sch_points END;
                IF delta>0 THEN
                    INSERT INTO club_points(club_id,user_id,amount,kind)
                    SELECT club_id,user_id,delta*10,'sch' FROM club_members WHERE user_id=NEW.user_id;
                END IF;
                RETURN NEW;
            END $$;
            CREATE TRIGGER club_sch AFTER INSERT OR UPDATE OF sch_points ON user_points
                FOR EACH ROW EXECUTE FUNCTION club_sch_credit();
            CREATE FUNCTION club_heart_credit() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                INSERT INTO club_points(club_id,user_id,amount,kind,like_id)
                SELECT m.club_id,m.user_id,1,'heart',NEW.id FROM post_comments c
                JOIN club_members m ON m.user_id=c.user_id
                JOIN posts p ON p.id=c.post_id AND p.status='published'
                WHERE c.id=NEW.comment_id AND c.user_id<>NEW.user_id;
                RETURN NEW;
            END $$;
            CREATE TRIGGER club_heart AFTER INSERT ON comment_likes
                FOR EACH ROW EXECUTE FUNCTION club_heart_credit();
            SQL);
        DB::table('permissions')->insert([
            ['name'=>'clubs.settings','description'=>'Cấu hình điểm tạo CLB'],
            ['name'=>'clubs.gift','description'=>'Tặng điểm CLB'],
        ]);
    }

    public function down(): void
    {
        DB::table('permissions')->whereIn('name',['clubs.settings','clubs.gift'])->delete();
        DB::unprepared('DROP TRIGGER club_sch ON user_points; DROP TRIGGER club_heart ON comment_likes;
            DROP FUNCTION club_sch_credit(), club_heart_credit();
            DROP TABLE club_points, club_posts, club_pending, club_members, clubs, club_settings;');
    }
};
