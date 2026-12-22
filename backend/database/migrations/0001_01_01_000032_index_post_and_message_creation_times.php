<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['posts', 'messages'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->index('created_at');
            });
        }
    }

    public function down(): void
    {
        foreach (['posts', 'messages'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropIndex(['created_at']);
            });
        }
    }
};
