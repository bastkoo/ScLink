<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('competition_registrations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('competition_id')->constrained('competitions')->restrictOnDelete();
            $table->foreignId('user_id')->index()->constrained('users')->restrictOnDelete();
            $table->timestamp('registered_at');
            $table->string('status', 20)->default('registered');
            $table->unique(['competition_id', 'user_id']);
        });

        DB::statement("ALTER TABLE competition_registrations ADD CONSTRAINT competition_registrations_status_check CHECK (status IN ('registered', 'cancelled', 'completed'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('competition_registrations');
    }
};
