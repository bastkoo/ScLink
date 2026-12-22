<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const TABLES = ['posts', 'post_comments', 'post_likes'];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            DB::statement("ALTER TABLE $name ALTER COLUMN user_id DROP NOT NULL, ADD COLUMN guest_id uuid");
        }
        Schema::table('post_likes', function (Blueprint $table) {
            $table->unique(['post_id', 'guest_id']);
        });
        Schema::create('comment_likes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('comment_id')->constrained('post_comments')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->index()->constrained()->cascadeOnDelete();
            $table->uuid('guest_id')->nullable();
            $table->timestamp('created_at');
            $table->unique(['comment_id', 'user_id']);
            $table->unique(['comment_id', 'guest_id']);
        });

        foreach ([...self::TABLES, 'comment_likes'] as $name) {
            DB::statement("ALTER TABLE $name ADD CONSTRAINT {$name}_actor_check CHECK (num_nonnulls(user_id, guest_id) = 1)");
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            if (DB::table($name)->whereNull('user_id')->exists()) {
                throw new RuntimeException('Guest content must be preserved before rollback.');
            }
        }
        Schema::dropIfExists('comment_likes');
        foreach (self::TABLES as $name) {
            DB::statement("ALTER TABLE $name ALTER COLUMN user_id SET NOT NULL, DROP COLUMN guest_id");
        }
    }
};
