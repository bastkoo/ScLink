<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE competition_questions ADD COLUMN archived_at timestamp');
        DB::statement('ALTER TABLE cup_rooms ADD COLUMN question_ids jsonb');
        DB::statement('ALTER TABLE competitions ADD COLUMN live_question_ids jsonb');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE competitions DROP COLUMN live_question_ids');
        DB::statement('ALTER TABLE cup_rooms DROP COLUMN question_ids');
        DB::statement('ALTER TABLE competition_questions DROP COLUMN archived_at');
    }
};
