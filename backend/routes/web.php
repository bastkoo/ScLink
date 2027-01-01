<?php

use App\Http\Controllers\SessionController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome');

Route::prefix('api/v1/auth')->controller(SessionController::class)->group(function () {
    Route::get('session', 'current');
    Route::post('register', 'register')->middleware('throttle:5,1');
    Route::post('login', 'login')->middleware('throttle:10,1');
    Route::middleware(\App\Http\Middleware\ActiveAccount::class)->group(function () {
        Route::get('devices', 'devices');
        Route::post('confirm', 'confirm')->middleware('throttle:5,1,confirm-');
        Route::post('devices/{id}', 'revoke');
    });
    Route::post('logout', 'logout');
});

Route::prefix('api/v1')->controller(\App\Http\Controllers\FeedController::class)->group(function () {
    Route::get('media/cloud/{key}', 'cloudMedia')->where('key', '[a-f0-9]{32}');
    Route::get('media/{file}', 'media')->where('file', '[a-zA-Z0-9]{40}\.(jpe?g|png|webp)');
    Route::get('questions/{id}', 'question')->whereNumber('id');
    Route::get('profiles/{id}', [\App\Http\Controllers\ProfileController::class, 'publicProfile'])->whereNumber('id');
    Route::get('profiles/{id}/posts', 'mine')->whereNumber('id');
    Route::get('curriculum', 'curriculum');
    Route::match(['patch','delete'], 'comments/{id}', 'manageComment')->whereNumber('id')->middleware('throttle:40,1,comment-edit-');
    Route::post('reports', [\App\Http\Controllers\ReportController::class,'store'])->middleware('throttle:15,1,reports-');
    Route::get('home-board', 'homeBoard');
    Route::get('posts', 'index');
    Route::post('board/reads', 'markBoardRead')->middleware([\App\Http\Middleware\ActiveAccount::class, 'throttle:120,1,board-reads-']);
    Route::post('confessions', 'store')->middleware('throttle:5,1,confessions-')->name('confessions.submit');
    Route::post('posts', 'store')->middleware([\App\Http\Middleware\ActiveAccount::class, 'throttle:10,1']);
    Route::get('hashtags', 'hashtags');
    Route::get('mentions', 'names')->middleware('throttle:120,1');
    Route::patch('posts/{post}', 'update')->whereNumber('post')->middleware('throttle:20,1');
    Route::delete('posts/{post}', 'destroy')->whereNumber('post')->middleware('throttle:20,1');
    Route::get('posts/{post}/comments/{id}/context', 'context')->whereNumber(['post','id']);
    Route::get('posts/{post}/comments', 'comments')->whereNumber('post');
    Route::post('posts/{post}/comments', 'comment')->whereNumber('post')->middleware([\App\Http\Middleware\ActiveAccount::class, 'throttle:30,1']);
    Route::match(['put', 'delete'], 'posts/{post}/like', 'postLike')->whereNumber('post')->middleware('throttle:90,1');
    Route::match(['put', 'delete'], 'comments/{comment}/like', 'commentLike')->whereNumber('comment')->middleware('throttle:90,1');
});

Route::prefix('api/v1/me')->middleware(\App\Http\Middleware\ActiveAccount::class)->group(function () {
    Route::get('/', [\App\Http\Controllers\ProfileController::class, 'show']);
    Route::post('/', [\App\Http\Controllers\ProfileController::class, 'update'])->middleware('throttle:10,1');
    Route::get('posts', [\App\Http\Controllers\FeedController::class, 'mine']);
    Route::post('notifications/read', [\App\Http\Controllers\InboxController::class, 'readNotifications']);
    Route::get('pet', [\App\Http\Controllers\PetController::class, 'show']);
    Route::post('pet', [\App\Http\Controllers\PetController::class, 'care'])->middleware('throttle:40,1,pet-');
    Route::get('wolf/{id?}', [\App\Http\Controllers\WolfController::class,'read'])->whereNumber('id');
    Route::post('wolf/{id?}', [\App\Http\Controllers\WolfController::class,'write'])->whereNumber('id')->middleware('throttle:60,1,wolf-');
    Route::get('friends/{id}', [\App\Http\Controllers\FriendController::class, 'index'])->whereNumber('id');
    Route::post('friends/{id}', [\App\Http\Controllers\FriendController::class, 'update'])->whereNumber('id')->middleware('throttle:30,1,friends-');
    Route::get('inbox', [\App\Http\Controllers\InboxController::class, 'overview']);
    Route::post('connections', [\App\Http\Controllers\ConnectionController::class, 'sync'])->middleware('throttle:100,1,connection-');
    Route::match(['put','delete'],'chats/{id}/block',[\App\Http\Controllers\ConnectionController::class,'block'])->whereNumber('id')->middleware('throttle:30,1,block-');
    Route::get('club-chat/{id}',[\App\Http\Controllers\ClubChatController::class,'history'])->whereNumber('id');
    Route::post('club-chat/{id}/{read?}',[\App\Http\Controllers\ClubChatController::class,'write'])->whereNumber('id')->where('read','read')->middleware('throttle:120,1,club-chat-');
    Route::get('presence', [\App\Http\Controllers\InboxController::class, 'presence'])->middleware('throttle:60,1');
    Route::post('room-presence/{kind}/{id}', \App\Http\Controllers\RoomPresenceController::class)
        ->whereIn('kind',['board','wolf'])->whereNumber('id')->middleware('throttle:60,1,room-tabs-');
    Route::post('game-queue', [\App\Http\Controllers\GameController::class, 'queue'])->middleware('throttle:60,1,game-queue-');
    Route::get('games/{id?}', [\App\Http\Controllers\GameController::class, 'show'])->whereNumber('id');
    Route::post('games/{id}/comments', [\App\Http\Controllers\GameController::class, 'comment'])->whereNumber('id')->middleware('throttle:30,1,game-comments-');
    Route::post('games/{id}', [\App\Http\Controllers\GameController::class, 'play'])->whereNumber('id')->middleware('throttle:90,1,games-');
    Route::get('chats', [\App\Http\Controllers\InboxController::class, 'chats']);
    Route::get('chats/{id}', [\App\Http\Controllers\InboxController::class, 'history'])->whereNumber('id');
    Route::post('chats/{id}/read', [\App\Http\Controllers\InboxController::class, 'readChat'])->whereNumber('id');
    Route::get('messages', [\App\Http\Controllers\InboxController::class, 'messages']);
    Route::post('messages/to/{id}', [\App\Http\Controllers\InboxController::class, 'send'])->whereNumber('id')->middleware('throttle:30,1');
    Route::post('messages/read', [\App\Http\Controllers\InboxController::class, 'markRead']);
});

Route::prefix('api/v1')->controller(\App\Http\Controllers\ManagementController::class)->group(function () {
    Route::get('announcements', 'announcementList');
    Route::get('announcements/active', 'activeAnnouncements');
    Route::get('announcements/{id}','announcementDetail')->whereNumber('id');
    Route::get('competitions/{id}/board', [\App\Http\Controllers\QuizController::class,'board'])->whereNumber('id');
    Route::get('cups/{id}', [\App\Http\Controllers\CupController::class,'show'])->whereNumber('id');
    Route::get('community', 'community');
    Route::middleware(\App\Http\Middleware\ActiveAccount::class)->group(function () {
        Route::get('cups/{id}/rounds/{stage}', [\App\Http\Controllers\CupController::class,'standings'])
            ->whereNumber('id')->where('stage','[123]');
        Route::post('cups/{id}', [\App\Http\Controllers\CupController::class,'play'])->whereNumber('id')->middleware('throttle:120,1');
        Route::post('competitions/{id}/play', [\App\Http\Controllers\QuizController::class,'play'])->whereNumber('id')->middleware('throttle:120,1');
        Route::post('competitions/{id}/register','registerContest')->whereNumber('id')->middleware('throttle:20,1');
        Route::post('checkin', 'checkin');
        Route::get('admin/reports', [\App\Http\Controllers\ReportController::class,'index']);
        Route::post('admin/reports/{id}', [\App\Http\Controllers\ReportController::class,'resolve'])->whereNumber('id');
        Route::get('admin', 'dashboard');
        Route::post('admin/accounts/{id}', 'account')->whereNumber('id');
        Route::post('admin/pets', [\App\Http\Controllers\PetController::class, 'configure']);
        Route::post('admin/roles', 'role');
        Route::get('admin/announcements', 'announcementArchive');
        Route::post('admin/announcements', 'announcement');
        Route::put('admin/announcements/{id}', 'announcement')->whereNumber('id');
        Route::delete('admin/announcements/{id}', 'removeAnnouncement')->whereNumber('id');
        Route::get('admin/competitions/{id}', 'details')->whereNumber('id');
        Route::post('admin/competitions', 'competition');
        Route::post('admin/competitions/{id}', 'publish')->whereNumber('id');
        Route::post('admin/effect', 'effect');
        Route::post('admin/missions', 'mission');
        Route::post('admin/missions/{id}', 'toggle')->whereNumber('id');
        Route::post('admin/competitions/{id}/medals','medals')->whereNumber('id');
        Route::post('admin/competitions/{id}/settings','updateContest')->whereNumber('id');
        Route::delete('admin/competitions/{id}/questions/{question}', 'deleteQuestion')->whereNumber(['id','question']);
        Route::post('admin/competitions/{id}/questions','questions')->whereNumber('id');
        Route::post('admin/reviews','review');
        Route::post('admin/reviews/{id}', 'review')->whereNumber('id');
    });
});

Route::prefix('api/v1/clubs')->controller(\App\Http\Controllers\ClubController::class)->group(function () {
    Route::get('/', 'show');
    Route::get('{id}', 'show')->whereNumber('id');
    Route::middleware([\App\Http\Middleware\ActiveAccount::class, 'throttle:60,1'])->group(function () {
        Route::post('/', 'create')->middleware('throttle:5,1');
        Route::post('settings', 'settings');
        Route::post('{id}', 'action')->whereNumber('id');
    });
});
