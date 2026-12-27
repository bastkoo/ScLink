<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE competitions
            ADD COLUMN rules_text text,
            ALTER COLUMN max_participants DROP NOT NULL,
            ADD CONSTRAINT quiz_requires_capacity CHECK (format = 'cup' OR max_participants IS NOT NULL)");
    }

    public function down(): void
    {
        DB::table('competitions')->whereNull('max_participants')->update(['max_participants' => 100000]);
        DB::statement('ALTER TABLE competitions DROP CONSTRAINT quiz_requires_capacity,
            ALTER COLUMN max_participants SET NOT NULL, DROP COLUMN rules_text');
    }
};
