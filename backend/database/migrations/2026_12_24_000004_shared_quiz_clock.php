<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Retain historical limits for archived contests only.
        DB::statement('ALTER TABLE competitions ALTER COLUMN duration_minutes DROP NOT NULL, ALTER COLUMN end_at DROP NOT NULL');
        DB::statement("ALTER TABLE competitions ADD CONSTRAINT competition_scheduled_end CHECK (status IN ('draft','cancelled') OR end_at IS NOT NULL)");
        DB::statement('ALTER TABLE competition_submissions ADD COLUMN saved_ms bigint, ADD COLUMN waiting_until timestamp');
        DB::statement("UPDATE competitions c SET duration_minutes = NULL, end_at = start_at +
            (SELECT SUM(time_seconds) FROM competition_questions WHERE competition_id = c.id) * INTERVAL '1 second'
            WHERE status='draft' OR (status='open' AND start_at > now() AT TIME ZONE 'UTC'
            AND EXISTS (SELECT 1 FROM competition_questions WHERE competition_id=c.id))");
    }

    public function down(): void
    {
        DB::statement("UPDATE competitions SET end_at=start_at + interval '1 minute' WHERE end_at IS NULL");
        DB::statement('UPDATE competitions SET duration_minutes=ceil(extract(epoch FROM end_at-start_at)/60) WHERE duration_minutes IS NULL');
        DB::statement('ALTER TABLE competitions DROP CONSTRAINT competition_scheduled_end, ALTER COLUMN duration_minutes SET NOT NULL, ALTER COLUMN end_at SET NOT NULL');
        DB::statement('ALTER TABLE competition_submissions DROP COLUMN saved_ms, DROP COLUMN waiting_until');
    }
};
