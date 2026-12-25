<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE user_pets DROP CONSTRAINT user_pets_pkey, ADD PRIMARY KEY (user_id, pet_id), ADD COLUMN selected boolean NOT NULL DEFAULT true');
        DB::statement('CREATE UNIQUE INDEX one_selected_pet ON user_pets(user_id) WHERE selected');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE user_pets DROP CONSTRAINT user_pets_pkey, ADD PRIMARY KEY (user_id), DROP COLUMN selected');
    }
};
