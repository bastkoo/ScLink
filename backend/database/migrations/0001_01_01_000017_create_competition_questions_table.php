<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competition_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('competition_id')->index()->constrained('competitions')->restrictOnDelete();
            $table->text('question_text');
            $table->string('question_type', 20);
            $table->integer('points')->default(1);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });

        DB::statement("ALTER TABLE competition_questions ADD CONSTRAINT competition_questions_question_type_check CHECK (question_type IN ('text', 'choice'))");
        DB::statement("ALTER TABLE competition_questions ADD CONSTRAINT competition_questions_points_check CHECK (points >= 0)");
        DB::statement("ALTER TABLE competition_questions ADD CONSTRAINT competition_questions_sort_order_check CHECK (sort_order >= 0)");
    }

    public function down(): void
    {
        Schema::dropIfExists('competition_questions');
    }
};
