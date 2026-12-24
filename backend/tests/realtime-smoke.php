<?php

use App\Services\LiveUpdates;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$id = (int) ($argv[1] ?? 0);
if (!$app->environment('local') || $id < 1500000000) {
    throw new RuntimeException('Use synthetic local IDs only');
}
if (!(LiveUpdates::online([$id])[$id] ?? false)) {
    throw new RuntimeException('Missing presence');
}
DB::beginTransaction();
LiveUpdates::arena($id + 1, [$id]);
DB::rollBack();
DB::transaction(fn () => LiveUpdates::arena($id, [$id]));
DB::transaction(fn () => LiveUpdates::lobby($id, 1, [$id], fn () => collect([(object) ['id' => $id]])));
$list = LiveUpdates::lobby($id, 1, [$id], fn () => throw new RuntimeException('Lobby miss'));
if ($list->first()->id !== $id) {
    throw new RuntimeException('Wrong lobby');
}
$request = Illuminate\Http\Request::create('/');
$request->setUserResolver(fn () => (object) ['id' => $id]);
$controller = app(App\Http\Controllers\InboxController::class);
$controller->overview($request);
DB::enableQueryLog();
$controller->overview($request);
if (DB::getQueryLog()) {
    throw new RuntimeException('Inbox cache miss');
}
echo "OK: presence, lobby, inbox (0 repeat queries)\n";
