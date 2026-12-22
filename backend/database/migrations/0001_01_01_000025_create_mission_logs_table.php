<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mission_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_mission_id')->index()->constrained('user_missions')->restrictOnDelete();
            $table->string('action_type', 50);
            $table->bigInteger('reference_id')->nullable();
            $table->timestamp('created_at');
        });

        DB::statement("ALTER TABLE mission_logs ADD CONSTRAINT mission_logs_action_type_check CHECK (action_type IN ('login', 'create_post', 'create_qa', 'create_comment', 'like_post', 'complete_competition', 'daily_checkin'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('mission_logs');
    }
};
