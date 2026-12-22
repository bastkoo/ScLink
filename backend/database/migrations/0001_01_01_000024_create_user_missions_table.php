<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_missions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->index()->constrained('users')->restrictOnDelete();
            $table->foreignId('mission_id')->index()->constrained('missions')->restrictOnDelete();
            $table->integer('progress')->default(0);
            $table->integer('target');
            $table->date('period_start');
            $table->date('period_end');
            $table->string('status', 20)->default('in_progress');
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE user_missions ADD CONSTRAINT user_missions_progress_check CHECK (progress >= 0)");
        DB::statement("ALTER TABLE user_missions ADD CONSTRAINT user_missions_target_check CHECK (target >= 0)");
        DB::statement("ALTER TABLE user_missions ADD CONSTRAINT user_missions_period_end_check CHECK (period_end >= period_start)");
        DB::statement("ALTER TABLE user_missions ADD CONSTRAINT user_missions_status_check CHECK (status IN ('in_progress', 'completed', 'expired', 'claimed'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('user_missions');
    }
};
