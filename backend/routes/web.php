<?php

use App\Http\Controllers\SessionController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome');

Route::prefix('api/v1/auth')->controller(SessionController::class)->group(function () {
    Route::get('session', 'current');
    Route::post('register', 'register')->middleware('throttle:5,1');
    Route::post('login', 'login')->middleware('throttle:10,1');
    Route::post('logout', 'logout');
});
