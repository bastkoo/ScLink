<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE club_members DROP CONSTRAINT club_members_check, ADD CONSTRAINT club_members_check CHECK (deputy IS NULL OR (deputy IN (1,2) AND seat<>1))');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE club_members DROP CONSTRAINT club_members_check, ADD CONSTRAINT club_members_check CHECK (deputy IN (1,2) AND seat<>1)');
    }
};
