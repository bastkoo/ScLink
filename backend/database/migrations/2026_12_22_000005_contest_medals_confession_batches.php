<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competition_medals', function (Blueprint $table) {
            $table->foreignId('competition_id')->constrained()->cascadeOnDelete();
            $table->string('medal', 10);
            $table->foreignId('badge_id')->unique()->constrained()->restrictOnDelete();
            $table->primary(['competition_id', 'medal']);
        });
        Schema::table('posts', fn (Blueprint $t) => $t->bigInteger('confession_number')->nullable()->unique());
        Schema::table('confession_reviews', fn (Blueprint $t) => $t->foreignId('published_post_id')->nullable()->constrained('posts')->restrictOnDelete());
    }

    public function down(): void
    {
        Schema::table('confession_reviews', fn (Blueprint $t) => $t->dropConstrainedForeignId('published_post_id'));
        Schema::table('posts', fn (Blueprint $t) => $t->dropColumn('confession_number'));
        Schema::dropIfExists('competition_medals');
    }
};
