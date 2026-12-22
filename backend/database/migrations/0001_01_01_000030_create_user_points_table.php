<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_points', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->restrictOnDelete();
            $table->bigInteger('sch_points')->default(0);
            $table->bigInteger('star_points')->default(0);
            $table->timestamp('updated_at');
        });

        DB::statement("ALTER TABLE user_points ADD CONSTRAINT user_points_sch_points_check CHECK (sch_points >= 0)");
        DB::statement("ALTER TABLE user_points ADD CONSTRAINT user_points_star_points_check CHECK (star_points >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('user_points');
    }
};
