<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['message_blocks', 'connection_skips'] as $name) {
            Schema::create($name, function (Blueprint $table) use ($name) {
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->foreignId('peer_id')->constrained('users')->cascadeOnDelete();
                $table->primary(['user_id', 'peer_id']);
                $table->index('peer_id');
                if ($name === 'connection_skips') {
                    $table->smallInteger('remaining');
                }
            });
        }
        Schema::create('connection_queue', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->uuid('ticket')->unique();
            $table->uuid('room')->nullable()->index();
            $table->timestamp('active_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('connection_queue');
        Schema::dropIfExists('connection_skips');
        Schema::dropIfExists('message_blocks');
    }
};
