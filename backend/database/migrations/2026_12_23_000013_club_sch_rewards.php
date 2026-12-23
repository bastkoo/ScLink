<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE club_settings ADD rewards_sch jsonb NOT NULL DEFAULT '[100,70,0,50,50]' CHECK (jsonb_typeof(rewards_sch)='array' AND jsonb_array_length(rewards_sch)=5)");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE club_settings DROP COLUMN rewards_sch');
    }
};
