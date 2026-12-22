<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competitions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('creator_id')->index()->constrained('users')->restrictOnDelete();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->text('thumbnail')->nullable();
            $table->integer('max_participants');
            $table->timestamp('start_at')->index();
            $table->timestamp('end_at');
            $table->integer('duration_minutes');
            $table->string('status', 20)->default('draft')->index();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE competitions ADD CONSTRAINT competitions_max_participants_check CHECK (max_participants > 0)");
        DB::statement("ALTER TABLE competitions ADD CONSTRAINT competitions_end_at_check CHECK (end_at > start_at)");
        DB::statement("ALTER TABLE competitions ADD CONSTRAINT competitions_duration_minutes_check CHECK (duration_minutes > 0)");
        DB::statement("ALTER TABLE competitions ADD CONSTRAINT competitions_status_check CHECK (status IN ('draft', 'open', 'ongoing', 'finished', 'cancelled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('competitions');
    }
};
