<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competition_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('competition_id')->index()->constrained('competitions')->restrictOnDelete();
            $table->foreignId('user_id')->index()->constrained('users')->restrictOnDelete();
            $table->decimal('score', 10, 2)->default(0);
            $table->timestamp('started_at');
            $table->timestamp('submitted_at')->nullable();
            $table->string('status', 20)->default('in_progress');
            $table->timestamps();
        });

        DB::statement("ALTER TABLE competition_submissions ADD CONSTRAINT competition_submissions_score_check CHECK (score >= 0)");
        DB::statement("ALTER TABLE competition_submissions ADD CONSTRAINT competition_submissions_status_check CHECK (status IN ('in_progress', 'submitted', 'graded', 'expired'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('competition_submissions');
    }
};
