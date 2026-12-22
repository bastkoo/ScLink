<?php

namespace App\Http\Controllers;

use App\Services\SocialActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ConnectionController extends Controller
{
    private static function lock(): void
    {
        // Serialize queue changes only. Audio and messages never touch the queue.
        DB::select('SELECT pg_advisory_xact_lock(82451512)');
    }

    public function block(Request $request, int $id)
    {
        $user = $request->user()->id;
        abort_if($user === $id, 422);
        $blocked = $request->isMethod('put');
        DB::transaction(function () use ($id, $user, $blocked) {
            self::lock();
            $ids = DB::table('users')->whereIn('id', [$id, $user])->orderBy('id')->lockForUpdate()->pluck('id');
            abort_unless($ids->count() === 2, 404);
            $key = ['user_id' => $user, 'peer_id' => $id];
            if (! $blocked) {
                DB::table('message_blocks')->where($key)->delete();

                return;
            }
            DB::table('message_blocks')->insertOrIgnore($key);
            $room = DB::table('connection_queue')->whereIn('user_id', $ids)->whereNotNull('room')
                ->groupBy('room')->havingRaw('count(*) = 2')->value('room');
            if ($room) {
                DB::table('connection_queue')->where('room', $room)->update(['room' => null]);
            }
        });

        return response()->json(['blocked' => $blocked])->header('X-Activity', SocialActivity::signal([$user, $id]));
    }

    public function sync(Request $request)
    {
        $data = $request->validate(['ticket' => 'required|uuid', 'action' => 'required|in:join,pulse,skip,leave', 'room' => 'required_if:action,skip|nullable|uuid']);
        $id = $request->user()->id;
        $room = DB::transaction(function () use ($id, $data) {
            self::lock();
            $queue = DB::table('connection_queue');
            $stale = (clone $queue)->where('active_at', '<', now()->subSeconds(22));
            $abandoned = (clone $stale)->whereNotNull('room')->pluck('room');
            $stale->delete();
            (clone $queue)->whereIn('room', $abandoned)->update(['room' => null]);
            $mine = (clone $queue)->where('user_id', $id);
            $entry = $mine->first();
            $action = $data['action'];
            if ($action === 'join') {
                abort_if($entry && $entry->ticket !== $data['ticket'], 409);
                if (! $entry) {
                    $queue->insert(['user_id' => $id, 'ticket' => $data['ticket'], 'active_at' => now()]);
                }
            } else {
                abort_unless($entry && $entry->ticket === $data['ticket'], 409);
            }
            if ($action === 'leave') {
                if ($entry->room) {
                    (clone $queue)->where('room', $entry->room)->update(['room' => null]);
                }
                $mine->delete();

                return null;
            }
            $mine->update(['active_at' => now()]);
            if ($entry?->room) {
                if ($action !== 'skip' || $entry->room !== $data['room']) {
                    return $entry->room;
                }
                $peer = (clone $queue)->where('room', $entry->room)->where('user_id', '<>', $id)->value('user_id');
                if ($peer) {
                    DB::table('connection_skips')->updateOrInsert(['user_id' => $id, 'peer_id' => $peer], ['remaining' => 5]);
                }
                (clone $queue)->where('room', $entry->room)->update(['room' => null]);
            }

            $candidates = DB::table('connection_queue as q')->join('users as u', 'q.user_id', '=', 'u.id')
                ->where('u.status', 'active')->whereNull('q.room')->where('q.user_id', '<>', $id)
                ->where('q.active_at', '>=', now()->subSeconds(10));
            foreach (['connection_skips', 'message_blocks'] as $table) {
                $candidates->whereNotExists(fn ($sub) => $sub->selectRaw('1')->from($table.' as ex')
                    ->whereRaw('((ex.user_id=? AND ex.peer_id=q.user_id) OR (ex.peer_id=? AND ex.user_id=q.user_id))', [$id, $id]));
            }
            $peer = $candidates->inRandomOrder()->value('q.user_id');
            if (! $peer) {
                return null;
            }
            $room = (string) Str::uuid();
            $pair = [$id, $peer];
            (clone $queue)->whereIn('user_id', $pair)->update(['room' => $room]);
            // Only actual new pairings count. Waiting, refreshing or leaving never consumes a turn.
            $skips = DB::table('connection_skips')->whereIn('user_id', $pair);
            (clone $skips)->where('remaining', 1)->delete();
            $skips->decrement('remaining');

            return $room;
        });

        return response()->json(compact('room'))->header('Cache-Control','private, no-store');
    }
}
