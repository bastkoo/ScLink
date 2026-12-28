<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('clubs:award', function () {
    \App\Services\ClubAwards::settle();
})->purpose('Close completed club seasons')->hourly()->timezone('Asia/Ho_Chi_Minh');

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('competitions:award', function () {
    \App\Services\CupArena::settle();
    $this->info('Medals awarded: '.\App\Services\CompetitionAwards::distribute());
})->purpose('Award competition medals to the top three finishers')->everyMinute();

Artisan::command('connections:prune', function () {
    \App\Http\Controllers\ConnectionController::prune();
})->purpose('Release disconnected random chat sessions')->everyMinute();

\Illuminate\Support\Facades\Schedule::call(function () {
    \Illuminate\Support\Facades\DB::table('login_devices')->where('expires_at', '<=', now())->delete();
})->name('auth:prune-devices')->daily();

\Illuminate\Support\Facades\Schedule::call(fn () => \App\Services\BoardPool::prune())
    ->name('board-games:prune')->everyMinute();

\Illuminate\Support\Facades\Schedule::call(function () {
    \Illuminate\Support\Facades\DB::table('wolf_rooms')->where('updated_at','<',now()->subHours(2))->delete();
})->name('wolf:cleanup')->everyTenMinutes();

\Illuminate\Support\Facades\Schedule::call(fn()=>\App\Http\Controllers\WolfController::settleEnded())->name('wolf:reset')->everyMinute();
