<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
            ALTER TABLE competitions
                ADD COLUMN format varchar(12) NOT NULL DEFAULT 'quiz' CHECK (format IN ('quiz','cup')),
                ADD COLUMN cup_minutes integer CHECK (cup_minutes BETWEEN 1 AND 10080),
                ADD COLUMN season varchar(24),
                ADD COLUMN trophy smallint CHECK (trophy BETWEEN 1 AND 10),
                ADD COLUMN cup_sch integer NOT NULL DEFAULT 0 CHECK (cup_sch >= 0),
                ADD COLUMN cup_beans integer NOT NULL DEFAULT 0 CHECK (cup_beans >= 0),
                ADD COLUMN cup_rules text,
                ADD CONSTRAINT cup_schedule CHECK (format <> 'cup' OR
                    (cup_minutes IS NOT NULL AND season IS NOT NULL AND trophy IS NOT NULL AND end_at IS NOT NULL
                     AND end_at = start_at + cup_minutes * INTERVAL '1 minute'));
            ALTER TABLE competition_questions ADD COLUMN stage smallint NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 3);
            CREATE TABLE cup_rooms (
                id bigserial PRIMARY KEY,
                competition_id bigint NOT NULL REFERENCES competitions(id),
                stage smallint NOT NULL CHECK (stage BETWEEN 1 AND 3),
                position integer NOT NULL DEFAULT 0,
                opened_ms bigint NOT NULL,
                closed boolean NOT NULL DEFAULT false
            );
            CREATE INDEX cup_active ON cup_rooms (competition_id) WHERE NOT closed;
            CREATE TABLE cup_entries (
                competition_id bigint NOT NULL REFERENCES competitions(id),
                user_id bigint NOT NULL REFERENCES users(id),
                stage smallint NOT NULL CHECK (stage BETWEEN 1 AND 3),
                status varchar(12) NOT NULL CHECK (status IN ('waiting','playing','passed','lost','finalist','winner','expired')),
                room_id bigint REFERENCES cup_rooms(id),
                seen_ms bigint NOT NULL,
                score integer NOT NULL DEFAULT 0,
                spent_ms bigint NOT NULL DEFAULT 0,
                PRIMARY KEY (competition_id,user_id,stage)
            );
            CREATE INDEX cup_queue ON cup_entries(competition_id,stage,status,seen_ms);
            CREATE INDEX cup_members ON cup_entries(room_id);
            CREATE INDEX cup_shelf ON cup_entries(user_id) WHERE status='winner';
            CREATE TABLE cup_answers (
                room_id bigint NOT NULL REFERENCES cup_rooms(id),
                user_id bigint NOT NULL REFERENCES users(id),
                question_id bigint NOT NULL REFERENCES competition_questions(id),
                value text NOT NULL,
                spent_ms integer NOT NULL,
                points integer NOT NULL,
                PRIMARY KEY (room_id,question_id,user_id)
            );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE cup_answers, cup_entries, cup_rooms;
            ALTER TABLE competition_questions DROP COLUMN stage;
            ALTER TABLE competitions DROP CONSTRAINT cup_schedule, DROP COLUMN format, DROP COLUMN cup_minutes,
            DROP COLUMN season, DROP COLUMN trophy, DROP COLUMN cup_sch, DROP COLUMN cup_beans, DROP COLUMN cup_rules;');
    }
};
