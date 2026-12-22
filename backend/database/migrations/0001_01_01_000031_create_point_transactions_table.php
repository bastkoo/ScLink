<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('point_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->index()->constrained('users')->restrictOnDelete();
            $table->string('point_type', 10);
            $table->bigInteger('amount');
            $table->bigInteger('balance_after');
            $table->string('transaction_type', 30);
            $table->text('reason');
            $table->string('reference_type', 50)->nullable();
            $table->bigInteger('reference_id')->nullable();
            $table->foreignId('performed_by')->nullable()->index()->constrained('users')->restrictOnDelete();
            $table->timestamp('created_at')->index();
        });

        DB::statement("ALTER TABLE point_transactions ADD CONSTRAINT point_transactions_point_type_check CHECK (point_type IN ('sch', 'star'))");
        DB::statement("ALTER TABLE point_transactions ADD CONSTRAINT point_transactions_amount_check CHECK (amount >= 0)");
        DB::statement("ALTER TABLE point_transactions ADD CONSTRAINT point_transactions_balance_after_check CHECK (balance_after >= 0)");
        DB::statement("ALTER TABLE point_transactions ADD CONSTRAINT point_transactions_transaction_type_check CHECK (transaction_type IN ('grant', 'reward', 'deduct', 'refund'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('point_transactions');
    }
};
