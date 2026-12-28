<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('roles')->insert(['name'=>'wolf_observer','description'=>'Giám sát phòng Ma Sói','created_at'=>now(),'updated_at'=>now()]);
    }

    public function down(): void
    {
        DB::table('roles')->where('name','wolf_observer')->delete();
    }
};
