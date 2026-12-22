<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competition_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('submission_id')->constrained('competition_submissions')->restrictOnDelete();
            $table->foreignId('question_id')->index()->constrained('competition_questions')->restrictOnDelete();
            $table->foreignId('selected_option_id')->nullable()->index()->constrained('competition_options')->restrictOnDelete();
            $table->text('answer_text')->nullable();
            $table->boolean('is_correct')->nullable();
            $table->decimal('earned_points', 10, 2)->default(0);
            $table->timestamps();
            $table->unique(['submission_id', 'question_id']);
        });

        DB::statement("ALTER TABLE competition_answers ADD CONSTRAINT competition_answers_earned_points_check CHECK (earned_points >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('competition_answers');
    }
};
