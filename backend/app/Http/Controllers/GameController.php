<?php

namespace App\Http\Controllers;

use App\Services\BoardPool;
use App\Services\BoardClock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use PChess\Chess\Chess;

class GameController extends Controller
{
    private function games(int $me)
    {
        return DB::table('board_games as g')->where(fn ($q) => $q->where('g.host_id', $me)->orWhere('g.guest_id', $me));
    }

    public function queue(Request $request)
    {
        $data = $request->validate(['minutes'=>BoardClock::RULE,'kind'=>'required|in:chess,caro','cancel'=>'sometimes|boolean']);
        $id = BoardPool::find($request->user()->id, $data['kind'], $request->boolean('cancel'),$request->integer('minutes',10));
        return response()->json(['game_id'=>$id]);
    }

    public function show(Request $request, ?int $id = null)
    {
        \App\Services\RoomPresence::prune('board',$id);
        $me = $request->user()->id;
        $games = $this->games($me)->join('users as h', 'h.id', '=', 'g.host_id')->join('users as v', 'v.id', '=', 'g.guest_id')
            ->leftJoin('user_profiles as a', 'a.user_id', '=', 'h.id')->leftJoin('user_profiles as b', 'b.user_id', '=', 'v.id')
            ->selectRaw("g.id,g.kind,g.minutes,g.host_id,g.guest_id,g.status,g.winner_id,coalesce(nullif(a.full_name,''),h.username) as host,coalesce(nullif(b.full_name,''),v.username) as guest");
        if (!$id) {
            BoardPool::prune();
            $items = $games->whereIn('g.status', ['playing','waiting'])->orderByDesc('g.updated_at')->get();
            return response()->json(compact('me','items'))->header('Cache-Control','no-store');
        }
        $game = $games->where('g.id', $id)->addSelect('g.deadline_ms','g.host_ms','g.guest_ms','g.timed_out','g.moves','g.ready_by','g.ready_until','g.round_no','g.host_score','g.guest_score')->first();
        if (!$game && $request->has('known')) return response()->json(['closed'=>true]);
        abort_unless($game, 404);
        $now = now()->getTimestampMs();
        if ($game->deadline_ms !== null && $game->deadline_ms <= $now) {
            BoardClock::expire($id);
            return $this->show($request,$id);
        }
        $game->server_ms = $now;
        if ($game->ready_until !== null && $game->ready_until <= $now) {
            if (DB::table('board_games')->where('id',$id)->where('ready_until','<=',$now)->delete()) {
                return response()->json(['closed'=>true]);
            }
            return $this->show($request,$id);
        }
        if ($game->ready_by === $me && $game->ready_until < $now + 60000) {
            DB::table('board_games')->where('id',$id)->where('ready_by',$me)->update(['ready_until'=>$now+120000]);
        }
        $comments = DB::table('game_comments')->where('game_id',$id);
        $last = $comments->max('id') ?? 0;
        $game->moves = json_decode($game->moves);
        $game->me = $me;
        $game->remaining = $game->ready_until === null || $game->ready_by ? null : max(0, $game->ready_until - now()->getTimestampMs());
        if ($game->remaining !== 0 && $request->isMethod('get')
            && $request->query('known') === $game->status.'-'.count($game->moves).'-'.$last.'-'.($game->ready_by ?? 0).'-'.$game->round_no) {
            return response()->json(['unchanged'=>true,'server_ms'=>$now])->header('Cache-Control','no-store');
        }
        $game->comments = $comments->orderByDesc('id')->limit(50)->get(['id','user_id','content','created_at'])->reverse()->values();
        if ($game->kind === 'chess') {
            $board = $this->board($game->moves);
            $game->fen = $board->fen();
            $game->check = $board->inCheck();
            $game->legal = $game->status === 'playing' ? array_values(array_map(fn ($m) => $m->from.$m->to.$m->promotion, $board->moves())) : [];
        }
        return response()->json($game)->header('Cache-Control','no-store');
    }

    public function comment(Request $request, int $id)
    {
        $data = $request->validate(['content'=>'required|string|max:600']);
        \App\Services\RoomPresence::prune('board',$id);
        $me = $request->user()->id;
        $round = $request->integer('round',1);
        DB::transaction(function () use ($me, $id, $data, $round) {
            $game = $this->games($me)->where('g.id',$id)->lockForUpdate()->firstOrFail();
            $this->ensure($game->round_no === $round && $game->status === 'playing', 'Bạn chỉ có thể bình luận khi đang chơi.');
            $players = [$game->host_id, $game->guest_id];
            $this->ensure(!DB::table('message_blocks')->whereIn('user_id',$players)->whereIn('peer_id',$players)->exists()
                && DB::table('users')->whereIn('id',$players)->where('status','active')->count() === 2, 'Không thể gửi bình luận.');
            DB::table('game_comments')->insert($data + ['game_id'=>$id,'user_id'=>$me]);
        });

        return response()->json(['sent'=>true], 201);
    }

    private function board(array $moves): Chess
    {
        $board = new Chess();
        foreach ($moves as $move) {
            $this->step($board, $move);
        }
        return $board;
    }

    private function step(Chess $board, string $move): void
    {
        $this->ensure(preg_match('/^[a-h][1-8][a-h][1-8][qrbn]?$/D', $move) &&
            $board->move(['from'=>substr($move,0,2),'to'=>substr($move,2,2),'promotion'=>$move[4]??null]), 'Nước cờ không hợp lệ.');
    }

    private function ensure(bool $valid, string $message): void
    {
        if (!$valid) {
            throw ValidationException::withMessages(['game' => $message]);
        }
    }

    private function five(array $moves, int $cell): bool
    {
        $cells = array_flip($moves);
        foreach ([[1,0],[0,1],[1,1],[1,-1]] as [$dx,$dy]) {
            $length = 1;
            foreach ([-1,1] as $d) {
                $x = $cell % 15;
                $y = intdiv($cell,15);
                while (true) {
                    $x += $d*$dx;
                    $y += $d*$dy;
                    if ($x < 0 || $x >= 15 || $y < 0 || $y >= 15) break;
                    $index = $cells[$y*15+$x] ?? null;
                    if ($index === null || $index%2 !== count($moves)%2) break;
                    $length++;
                }
            }
            if ($length >= 5) return true;
        }
        return false;
    }

    private function rematch(object $game, int $me, string $action, array $players): void
    {
        $this->ensure(in_array($game->status, ['won','draw'], true) && $game->ready_until > now()->getTimestampMs(), 'Ván này không thể đăng ký chơi lại.');
        $row = DB::table('board_games')->where('id', $game->id);
        if ($action === 'unready') {
            abort_unless($game->ready_by === $me, 403);
            $row->update(['ready_by'=>null, 'ready_until'=>now()->getTimestampMs()+15000]);
            return;
        }
        if ($game->ready_by === $me) return;

        if (!$game->message_id) {
            DB::select('SELECT pg_advisory_xact_lock(713908, 42)');
            $this->ensure(!DB::table('board_games')->whereNull('message_id')->where('status','playing')
                ->where(fn ($q) => $q->whereIn('host_id',$players)->orWhereIn('guest_id',$players))->exists(),
                'Một người đã vào ván khác.');
            DB::table('board_queue')->whereIn('user_id',$players)->delete();
        }
        DB::table('users')->whereIn('id',$players)->orderBy('id')->lockForUpdate()->get();
        $this->ensure(!DB::table('board_games')->whereIn('host_id',$players)->whereIn('guest_id',$players)
            ->where('kind',$game->kind)->where('id','>',$game->id)->exists(), 'Hai bạn đã có ván mới. Hãy mở mục Giải trí.');
        if (!$game->ready_by) {
            $row->update(['ready_by'=>$me,'ready_until'=>now()->getTimestampMs()+120000]);
            return;
        }

        DB::table('game_comments')->where('game_id',$game->id)->delete();
        $row->update(BoardClock::start($game->minutes) + [
            'host_id'=>$game->guest_id, 'guest_id'=>$game->host_id,
            'host_score'=>$game->guest_score, 'guest_score'=>$game->host_score,
            'round_no'=>$game->round_no+1, 'moves'=>'[]', 'status'=>'playing',
            'ready_by'=>null, 'ready_until'=>null, 'winner_id'=>null, 'updated_at'=>now(),
        ]);
    }

    public function play(Request $request, int $id)
    {
        \App\Services\RoomPresence::prune('board',$id);
        $me = $request->user()->id;
        $request->validate(['action'=>'required|in:accept,decline,cancel,resign,move,ready,unready,finish','round'=>'sometimes|integer|min:1','ply'=>'required_if:action,move|integer|min:0','move'=>'required_if:action,move|string|max:5']);
        DB::transaction(function () use ($id,$me,$request) {
            $game = $this->games($me)->where('g.id',$id)->lockForUpdate()->firstOrFail();
            $at = now()->getTimestampMs();
            if ($game->deadline_ms !== null && $game->deadline_ms <= $at) {
                BoardClock::expire($id);
                return;
            }
            $host = $game->host_id === $me;
            $players = [$game->host_id,$game->guest_id];
            $action = $request->input('action');
            $this->ensure($request->integer('round',1) === $game->round_no, 'Ván đã thay đổi. Hãy thử lại.');
            if ($action === 'finish') {
                $this->ensure(in_array($game->status,['won','draw'],true), 'Ván chưa kết thúc.');
                DB::table('board_games')->where('id',$id)->delete();
                return;
            }
            $update = ['updated_at'=>now()];
            if (in_array($action,['accept','move','ready'],true)) {
                $this->ensure(!DB::table('message_blocks')->whereIn('user_id',$players)->whereIn('peer_id',$players)->exists()
                    && DB::table('users')->whereIn('id',$players)->where('status','active')->count()===2, 'Không thể tiếp tục với người chơi này.');
            }
            if (in_array($action,['ready','unready'],true)) {
                $this->rematch($game, $me, $action, $players);
                return;
            }
            if (in_array($action,['cancel','accept','decline'],true)) {
                $this->ensure($game->status === 'waiting', 'Lời mời đã được xử lý.');
                abort_unless($host === ($action === 'cancel'),403);
                if ($action === 'accept') $update += BoardClock::start($game->minutes);
                $update['status'] = ['cancel'=>'cancelled','accept'=>'playing','decline'=>'declined'][$action];
            } else {
                $this->ensure($game->status === 'playing', 'Ván chơi chưa bắt đầu hoặc đã kết thúc.');
                $moves = json_decode($game->moves);
                if ($game->deadline_ms !== null) {
                    $update[count($moves)%2 === 0 ? 'host_ms' : 'guest_ms'] = $game->deadline_ms - $at;
                }
                if ($action === 'resign') {
                    $update += ['status'=>'won','winner_id'=>$host ? $game->guest_id : $game->host_id];
                } else {
                    $this->ensure(count($moves) === $request->integer('ply') && $players[count($moves)%2] === $me, 'Chưa đến lượt bạn hoặc bàn cờ đã thay đổi.');
                    $move = $request->input('move');
                    if ($game->kind === 'chess') {
                        $board = $this->board($moves);
                        $this->step($board,$move);
                        $won = $board->inCheckmate();
                        $draw = $board->inDraw();
                    } else {
                        $this->ensure((string)(int)$move === $move && (int)$move >= 0 && (int)$move < 225 && !in_array($move,$moves,true), 'Hãy chọn một ô trống.');
                        $won = $this->five($moves,(int)$move);
                        $draw = count($moves) === 224;
                    }
                    if ($game->deadline_ms !== null) {
                        $update['deadline_ms'] = now()->getTimestampMs() + ($host ? $game->guest_ms : $game->host_ms);
                    }
                    $moves[] = $move;
                    $update['moves'] = json_encode($moves);
                    if ($won) {
                        $update += ['status'=>'won','winner_id'=>$me];
                    } elseif ($draw) {
                        $update['status'] = 'draw';
                    }
                }
            }
            if (in_array($update['status'] ?? null, ['won','draw'], true)) {
                if (isset($update['winner_id'])) {
                    $score = $update['winner_id'] === $game->host_id ? 'host_score' : 'guest_score';
                    $update[$score] = $game->$score + 1;
                }
                $update['deadline_ms'] = null;
                $update['ready_until'] = now()->getTimestampMs() + 15000;
            }
            DB::table('board_games')->where('id',$id)->update($update);
        });
        if ($request->input('action') === 'finish') return response()->json(['closed'=>true]);
        $response = $this->show($request,$id);
        $game = $response->getData();
        if (!empty($game->closed)) return $response;
        if ($request->input('action') !== 'move' || $game->status !== 'playing') {
            $response->header('X-Activity', \App\Services\SocialActivity::signal([$game->host_id, $game->guest_id]));
        }
        return $response;
    }
}
