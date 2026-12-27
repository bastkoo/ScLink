<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class BoardPool
{
    public static function prune(): void
    {
        BoardClock::expire();
        $now = now()->getTimestampMs();
        DB::table('board_queue')->where('expires','<=',$now)->delete();
        DB::table('board_games')->where(function ($q) use ($now) {
            $q->whereIn('status',['cancelled','declined'])
                ->orWhere(fn ($q) => $q->whereIn('status',['won','draw'])
                    ->where(fn ($q) => $q->whereNull('ready_until')->orWhereNotNull('next_id')
                        ->orWhere('ready_until','<=',$now)))
                ->orWhere(fn ($q) => $q->where('status','playing')->whereNull('message_id')
                    ->where('updated_at','<',now()->subHours(2)));
        })->delete();
    }

    public static function find(int $me, string $kind, bool $cancel, int $minutes = 10): ?int
    {
        return DB::transaction(function () use ($me,$kind,$cancel,$minutes) {
            // Serialize the short queue transaction, including simultaneous first arrivals.
            DB::select('SELECT pg_advisory_xact_lock(713908, 42)');
            $now = now()->getTimestampMs();
            $mine = DB::table('board_queue')->where('user_id',$me);
            $mine->delete();
            BoardClock::expire();
            $current = DB::table('board_games')->whereNull('message_id')->where('status','playing')
                ->where(fn ($q) => $q->where('host_id',$me)->orWhere('guest_id',$me))->first(['id','kind']);
            if ($current && $current->kind !== $kind) {
                throw \Illuminate\Validation\ValidationException::withMessages(['kind'=>'Bạn đang chơi trò khác. Hãy mở lại trong Ván của bạn.']);
            }
            if ($current || $cancel) return $current?->id;

            $peer = DB::table('board_queue as q')->join('users as u','u.id','=','q.user_id')
                ->where('u.status','active')->where('q.kind',$kind)->where('q.minutes',$minutes)->where('q.expires','>',$now)
                ->whereRaw('NOT EXISTS (SELECT 1 FROM message_blocks b WHERE
                    (b.user_id=? AND b.peer_id=q.user_id) OR (b.peer_id=? AND b.user_id=q.user_id))',[$me,$me])
                ->whereRaw("NOT EXISTS (SELECT 1 FROM board_games g WHERE g.kind=q.kind
                    AND (g.status IN ('waiting','playing') OR g.ready_by IS NOT NULL)
                    AND ((g.host_id=? AND g.guest_id=q.user_id) OR (g.guest_id=? AND g.host_id=q.user_id)))",[$me,$me])
                ->inRandomOrder()->value('q.user_id');
            if (!$peer) {
                DB::table('board_queue')->insert(['user_id'=>$me,'kind'=>$kind,'minutes'=>$minutes,'expires'=>$now+8000]);
                return null;
            }
            DB::table('board_queue')->where('user_id',$peer)->delete();

            return DB::table('board_games')->insertGetId(BoardClock::start($minutes) + [
                'kind'=>$kind,'host_id'=>$peer,'guest_id'=>$me,'status'=>'playing','updated_at'=>now(),
            ]);
        }, 3);
    }
}
