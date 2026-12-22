<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('badges', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->text('description')->nullable();
            $table->text('image_url')->nullable();
            $table->string('badge_type', 30);
            $table->integer('condition_value')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        DB::statement("ALTER TABLE badges ADD CONSTRAINT badges_badge_type_check CHECK (badge_type IN ('streak', 'mission', 'competition', 'special'))");
        DB::statement("ALTER TABLE badges ADD CONSTRAINT badges_condition_value_check CHECK (condition_value >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('badges');
    }
};
