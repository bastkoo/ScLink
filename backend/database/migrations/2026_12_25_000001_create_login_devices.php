<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('login_devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->index('user_id');
            $table->string('label', 80);
            $table->char('token_hash', 64)->nullable()->unique();
            $table->timestampTz('last_seen_at');
            $table->timestampTz('expires_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('login_devices');
    }
};
