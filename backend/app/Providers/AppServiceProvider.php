<?php

namespace App\Providers;

use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        \Illuminate\Support\Facades\DB::listen(\App\Services\ReadCache::written(...));

        // Limit OPcache to artisan serve on Windows. Respect existing PHP configuration.
        if (PHP_OS_FAMILY === 'Windows' && $this->app->environment('local')
            && $this->app->runningConsoleCommand('serve')
            && ! extension_loaded('Zend OPcache') && ! getenv('PHP_INI_SCAN_DIR')
            && ! php_ini_scanned_files() && is_file(ini_get('extension_dir').'/php_opcache.dll')) {
            ServeCommand::$passthroughVariables[] = 'PHP_INI_SCAN_DIR';
            $_ENV['PHP_INI_SCAN_DIR'] = base_path('dev/php');
        }
    }
}
