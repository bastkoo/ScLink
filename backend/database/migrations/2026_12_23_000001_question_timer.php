<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('competition_questions', function (Blueprint $table) {
            $table->integer('time_seconds')->default(30);
        });
    }

    public function down(): void
    {
        Schema::table('competition_questions', fn (Blueprint $table) => $table->dropColumn('time_seconds'));
    }
};
