<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pets', function (Blueprint $table) {
            $table->id();
            $table->string('name', 60)->unique();
            $table->string('species', 24);
            $table->integer('level_two')->default(200);
            $table->integer('level_three')->default(500);
            $table->timestamps();
        });
        DB::statement('ALTER TABLE pets ADD CONSTRAINT pets_levels CHECK (level_two > 0 AND level_three > 0)');
        foreach (['cat' => 'Mèo', 'dog' => 'Chó', 'hamster' => 'Chuột hamster', 'capybara' => 'Capybara'] as $species => $name) {
            DB::table('pets')->insert(compact('species', 'name') + ['created_at' => now(), 'updated_at' => now()]);
        }
        Schema::create('user_pets', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->foreignId('pet_id')->constrained('pets')->restrictOnDelete();
            $table->integer('fed')->default(0);
            $table->boolean('visible')->default(true);
            $table->timestamps();
        });
        DB::statement('ALTER TABLE user_pets ADD CONSTRAINT pet_growth CHECK (fed >= 0)');
        Schema::create('bean_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->index()->constrained()->restrictOnDelete();
            $table->string('event_key', 100)->unique();
            $table->integer('amount');
            $table->string('kind', 16);
            $table->timestamp('created_at');
        });
        DB::statement("ALTER TABLE bean_transactions ADD CONSTRAINT bean_direction CHECK ((kind='grant' AND amount>0) OR (kind='feed' AND amount<0))");
    }

    public function down(): void
    {
        Schema::dropIfExists('bean_transactions');
        Schema::dropIfExists('user_pets');
        Schema::dropIfExists('pets');
    }
};
