<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->index()->constrained('conversations')->restrictOnDelete();
            $table->foreignId('sender_id')->index()->constrained('users')->restrictOnDelete();
            $table->text('content')->nullable();
            $table->string('message_type', 20)->default('text');
            $table->foreignId('reply_to_id')->nullable()->index()->constrained('messages')->nullOnDelete();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE messages ADD CONSTRAINT messages_message_type_check CHECK (message_type IN ('text', 'image', 'file'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('messages');
    }
};
