<?php

use App\Services\Hashtags;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_reads', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 25);
            $table->bigInteger('event');
            $table->timestamp('read_at')->useCurrent();
            $table->primary(['user_id', 'kind', 'event']);
        });
        Schema::create('post_hashtags', function (Blueprint $table) {
            $table->foreignId('post_id')->constrained()->cascadeOnDelete();
            $table->string('tag', 64)->index();
            $table->text('normalized');
            $table->primary(['post_id', 'tag']);
        });
        DB::table('posts')->select('id','title','content')
            ->where(fn ($q) => $q->where('content','like','%#%')->orWhere('title','like','%#%'))
            ->chunkById(250, fn ($rows) => $rows->each(fn ($row) => Hashtags::sync($row)));
    }

    public function down(): void
    {
        Schema::dropIfExists('post_hashtags');
        Schema::dropIfExists('notification_reads');
    }
};
