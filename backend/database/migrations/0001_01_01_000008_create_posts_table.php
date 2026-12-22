<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->index()->constrained('users')->restrictOnDelete();
            $table->string('post_type', 30)->index();
            $table->string('title', 255)->nullable();
            $table->text('content');
            $table->boolean('is_anonymous')->default(false);
            $table->string('status', 20)->default('published');
            $table->timestamps();
        });

        DB::statement("ALTER TABLE posts ADD CONSTRAINT posts_post_type_check CHECK (post_type IN ('qa', 'chat', 'confession'))");
        DB::statement("ALTER TABLE posts ADD CONSTRAINT posts_status_check CHECK (status IN ('published', 'hidden', 'deleted'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('posts');
    }
};
