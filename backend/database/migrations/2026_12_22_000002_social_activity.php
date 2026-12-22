<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mentions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->index()->constrained()->cascadeOnDelete();
            $table->foreignId('post_id')->index()->constrained()->cascadeOnDelete();
            $table->foreignId('comment_id')->nullable()->index()->constrained('post_comments')->cascadeOnDelete();
        });
        Schema::table('conversation_members', function (Blueprint $table) {
            $table->unsignedBigInteger('read_message_id')->nullable();
        });
        DB::statement('CREATE INDEX scholink_chat_history ON messages(conversation_id, id DESC)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX scholink_chat_history');
        Schema::table('conversation_members', fn (Blueprint $table) => $table->dropColumn('read_message_id'));
        Schema::dropIfExists('mentions');
    }
};
