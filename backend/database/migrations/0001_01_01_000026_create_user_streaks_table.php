<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_streaks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->restrictOnDelete();
            $table->integer('current_streak')->default(0);
            $table->integer('longest_streak')->default(0);
            $table->date('last_active_date')->nullable();
            $table->timestamp('updated_at');
        });

        DB::statement("ALTER TABLE user_streaks ADD CONSTRAINT user_streaks_current_streak_check CHECK (current_streak >= 0)");
        DB::statement("ALTER TABLE user_streaks ADD CONSTRAINT user_streaks_longest_streak_check CHECK (longest_streak >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('user_streaks');
    }
};
