<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
 ALTER TABLE club_settings ADD beans jsonb NOT NULL DEFAULT '[200,150,100,80,50]',
 ADD next_year int NOT NULL DEFAULT extract(year from clock_timestamp() at time zone 'Asia/Ho_Chi_Minh');
 CREATE TABLE club_rewards (
  season int NOT NULL, user_id bigint REFERENCES users(id) ON DELETE CASCADE,
  club_id bigint, place int NOT NULL CHECK(place BETWEEN 1 AND 20),
  beans int NOT NULL, sch int NOT NULL, sample boolean NOT NULL DEFAULT false,
  PRIMARY KEY(user_id,season)
 );
 -- Preserve rows removed after midnight until the scheduler catches up.
 CREATE TABLE club_departures (club_id bigint,user_id bigint,joined_at timestamp,left_at timestamp);
 CREATE TABLE club_reversals (club_id bigint,amount bigint,created_at timestamp,removed_at timestamp);
 CREATE FUNCTION club_capture_close() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE t timestamp := clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh';
 BEGIN
 IF extract(year from t) > (SELECT next_year FROM club_settings) THEN
   IF TG_TABLE_NAME='club_members' THEN
     INSERT INTO club_departures VALUES (OLD.club_id,OLD.user_id,OLD.joined_at,t);
   ELSE
     INSERT INTO club_reversals VALUES (OLD.club_id,OLD.amount,OLD.created_at,t);
   END IF;
 END IF;
 RETURN OLD;
 END $$;
 CREATE TRIGGER preserve_members BEFORE DELETE ON club_members FOR EACH ROW EXECUTE FUNCTION club_capture_close();
 CREATE TRIGGER preserve_points BEFORE DELETE ON club_points FOR EACH ROW EXECUTE FUNCTION club_capture_close();
 ALTER TABLE club_members ADD chat_read bigint NOT NULL DEFAULT 0;
 CREATE TABLE club_messages (
 id bigserial PRIMARY KEY,club_id bigint NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
 sender_id bigint NOT NULL REFERENCES users(id),content varchar(3000) NOT NULL,
 sent_at timestamptz NOT NULL DEFAULT clock_timestamp()
 );
 CREATE INDEX club_chat_history ON club_messages(club_id,id);
 SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TRIGGER preserve_members ON club_members; DROP TRIGGER preserve_points ON club_points;
 DROP FUNCTION club_capture_close(); DROP TABLE club_departures,club_reversals,club_rewards,club_messages;
 ALTER TABLE club_members DROP chat_read; ALTER TABLE club_settings DROP beans,DROP next_year;');
    }
};
