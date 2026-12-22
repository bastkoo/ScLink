<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('confession_reviews', function (Blueprint $t) {
            $t->foreignId('post_id')->primary()->constrained()->cascadeOnDelete();
            $t->foreignId('reviewer_id')->nullable()->constrained('users');
            $t->boolean('approved')->nullable();
            $t->timestamp('reviewed_at')->nullable();
        });
        Schema::create('announcements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('author_id')->constrained('users');
            $t->string('title');
            $t->text('content');
            $t->timestamps();
        });
        foreach (['announcements.publish', 'missions.manage'] as $name) {
            DB::table('permissions')->insertOrIgnore(['name' => $name]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('confession_reviews');
        Schema::dropIfExists('announcements');
        DB::table('permissions')->whereIn('name', ['announcements.publish', 'missions.manage'])->delete();
    }
};
