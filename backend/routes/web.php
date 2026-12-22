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

Route::prefix('api/v1')->controller(\App\Http\Controllers\FeedController::class)->group(function () {
    Route::get('media/cloud/{key}', 'cloudMedia')->where('key', '[a-f0-9]{32}');
    Route::get('media/{file}', 'media')->where('file', '[a-zA-Z0-9]{40}\.(jpe?g|png|webp)');
    Route::get('posts', 'index');
    Route::post('posts', 'store')->middleware('throttle:10,1');
    Route::get('posts/{post}/comments', 'comments')->whereNumber('post');
    Route::post('posts/{post}/comments', 'comment')->whereNumber('post')->middleware('throttle:30,1');
    Route::match(['put', 'delete'], 'posts/{post}/like', 'postLike')->whereNumber('post')->middleware('throttle:90,1');
    Route::match(['put', 'delete'], 'comments/{comment}/like', 'commentLike')->whereNumber('comment')->middleware('throttle:90,1');
});
