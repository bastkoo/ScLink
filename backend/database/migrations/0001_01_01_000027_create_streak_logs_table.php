<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('streak_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->date('activity_date');
            $table->integer('streak_value');
            $table->timestamp('created_at');
            $table->unique(['user_id', 'activity_date']);
        });

        DB::statement("ALTER TABLE streak_logs ADD CONSTRAINT streak_logs_streak_value_check CHECK (streak_value >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('streak_logs');
    }
};
