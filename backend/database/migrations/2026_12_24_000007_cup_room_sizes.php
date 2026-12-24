<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        foreach ([1,2,3] as $stage) {
            DB::statement("ALTER TABLE competitions ADD COLUMN room_size_$stage integer NOT NULL DEFAULT 4 CHECK (room_size_$stage >= 2)");
        }
        DB::statement("UPDATE competition_questions q SET sort_order = ranked.n FROM (
            SELECT q.id, row_number() OVER (PARTITION BY competition_id,stage ORDER BY sort_order,q.id) AS n
            FROM competition_questions q JOIN competitions c ON c.id=q.competition_id WHERE c.format='cup'
        ) ranked WHERE ranked.id=q.id");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE competitions DROP COLUMN room_size_1, DROP COLUMN room_size_2, DROP COLUMN room_size_3');
    }
};
