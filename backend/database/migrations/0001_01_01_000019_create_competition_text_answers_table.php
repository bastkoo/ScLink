<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competition_text_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_id')->index()->constrained('competition_questions')->cascadeOnDelete();
            $table->text('correct_answer');
            $table->string('match_mode', 20);
            $table->timestamps();
        });

        DB::statement("ALTER TABLE competition_text_answers ADD CONSTRAINT competition_text_answers_match_mode_check CHECK (match_mode IN ('exact', 'normalized'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('competition_text_answers');
    }
};
