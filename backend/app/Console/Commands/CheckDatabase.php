<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use PDOException;

class CheckDatabase extends Command
{
    protected $signature = 'db:check';

    protected $description = 'Check PostgreSQL connectivity without modifying data';

    public function handle(): int
    {
        try {
            $name = DB::selectOne('select current_database() as name')->name;
        } catch (PDOException $exception) {
            $this->error('PostgreSQL: '.strtok($exception->getMessage(), "\n"));

            return self::FAILURE;
        }

        $this->info("Connected to PostgreSQL database: {$name}");

        return self::SUCCESS;
    }
}