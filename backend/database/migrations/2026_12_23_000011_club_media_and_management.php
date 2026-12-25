<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE clubs ALTER COLUMN logo DROP NOT NULL');
        DB::statement('CREATE TABLE club_post_images (
            id bigserial PRIMARY KEY, post_id bigint NOT NULL REFERENCES club_posts(id) ON DELETE CASCADE,
            image_url text NOT NULL UNIQUE
        )');
        DB::statement('CREATE INDEX club_post_images_post ON club_post_images(post_id)');
        DB::table('permissions')->insert(['name'=>'clubs.manage','description'=>'Xóa logo và giải tán CLB']);
    }

    public function down(): void
    {
        DB::table('permissions')->where('name','clubs.manage')->delete();
        DB::statement('ALTER TABLE clubs ALTER COLUMN logo SET NOT NULL');
        DB::statement('DROP TABLE club_post_images');
    }
};
