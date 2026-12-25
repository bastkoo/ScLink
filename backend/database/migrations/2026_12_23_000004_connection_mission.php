<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const ACTIONS = "'login', 'create_post', 'create_qa', 'create_comment', 'like_post', 'complete_competition', 'daily_checkin'";

    private function change(bool $enable): void
    {
        $actions = self::ACTIONS.($enable ? ", 'connect_friend'" : '');
        foreach (['missions', 'mission_logs'] as $table) {
            if (DB::table($table)->whereRaw("action_type NOT IN ($actions)")->exists()) {
                throw new RuntimeException("Unsupported action_type in $table");
            }
            DB::statement("ALTER TABLE $table DROP CONSTRAINT {$table}_action_type_check,
                ADD CONSTRAINT {$table}_action_type_check CHECK (action_type IN ($actions))");
        }
    }

    public function up(): void
    {
        $this->change(true);
    }

    public function down(): void
    {
        $this->change(false);
    }
};
