<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['board_games','wolf_rooms'] as $table) {
            DB::statement("ALTER TABLE $table ADD COLUMN room_tabs jsonb NOT NULL DEFAULT '{}',
                ADD COLUMN room_due bigint NOT NULL DEFAULT (extract(epoch FROM statement_timestamp())::bigint+600)");
            DB::statement("CREATE INDEX {$table}_room_due ON $table(room_due)");
        }
    }

    public function down(): void
    {
        foreach (['board_games','wolf_rooms'] as $table) {
            DB::statement("ALTER TABLE $table DROP COLUMN room_tabs, DROP COLUMN room_due");
        }
    }
};
