<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('missions', function (Blueprint $table) {
            $table->id();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->string('mission_type', 20);
            $table->string('action_type', 50);
            $table->integer('target_count');
            $table->integer('reward_stars')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamp('start_at')->nullable();
            $table->timestamp('end_at')->nullable();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE missions ADD CONSTRAINT missions_mission_type_check CHECK (mission_type IN ('daily', 'weekly', 'special'))");
        DB::statement("ALTER TABLE missions ADD CONSTRAINT missions_target_count_check CHECK (target_count >= 0)");
        DB::statement("ALTER TABLE missions ADD CONSTRAINT missions_reward_stars_check CHECK (reward_stars >= 0)");
        DB::statement("ALTER TABLE missions ADD CONSTRAINT missions_end_at_check CHECK (end_at > start_at)");
        DB::statement("ALTER TABLE missions ADD CONSTRAINT missions_action_type_check CHECK (action_type IN ('login', 'create_post', 'create_qa', 'create_comment', 'like_post', 'complete_competition', 'daily_checkin'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('missions');
    }
};
