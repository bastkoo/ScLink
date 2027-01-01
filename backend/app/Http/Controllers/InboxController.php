<?php

namespace App\Http\Controllers;

use App\Services\ReadCache;
use App\Services\LiveUpdates;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InboxController extends Controller
{
    private function incoming(int $id)
    {
        return DB::table('messages as m')
            ->join('conversation_members as cm', 'cm.conversation_id', '=', 'm.conversation_id')
            ->where('cm.user_id', $id)->where('m.sender_id', '<>', $id)
            ->whereColumn('m.created_at', '>=', 'cm.joined_at');
    }

    public function overview(Request $request)
    {
        $id = $request->user()->id;
        $unread = ReadCache::get('unread', 'unread:'.$id, 15, fn () => $this->incoming($id)
            ->whereRaw('(CASE WHEN cm.read_message_id IS NULL THEN cm.last_read_at IS NULL OR m.created_at > cm.last_read_at ELSE m.id > cm.read_message_id END)')->count() + ClubChatController::unread($id));
        if ($request->boolean('count_only')) {
            return response()->json(['unread' => $unread])->header('Cache-Control', 'private, no-store');
        }

        $request->validate(['before' => 'nullable|date', 'kind' => 'nullable|string|max:25', 'event' => 'nullable|integer']);
        $params = [$id];
        $cursor = '';
        if ($request->filled('before')) {
            $cursor = 'WHERE (e.happened,e.kind,e.event) < (?::timestamp,?,?)';
            array_push($params, $request->before, $request->kind, $request->integer('event'));
        }
        $source = $this->notificationSource();
        $load = fn () => DB::select(<<<SQL
            $source, counted AS (
                SELECT e.*, count(*) FILTER (WHERE NOT e.is_read) OVER () AS total_unread FROM visible e
            )
            SELECT * FROM counted e $cursor ORDER BY e.happened DESC,e.kind DESC,e.event DESC LIMIT 16
        SQL, $params);
        $notifications = $cursor === '' ? ReadCache::get('bell', 'bell:'.$id, 30, $load) : $load();
        $more = count($notifications) > 15;
        $notificationUnread = $notifications[0]->total_unread ?? 0;
        $notifications = array_slice($notifications, 0, 15);
        foreach ($notifications as $row) unset($row->total_unread);

        return response()->json(compact('notifications', 'unread', 'more', 'notificationUnread'))->header('Cache-Control', 'private, no-store');
    }

    public function readNotifications(Request $request)
    {
        $id = $request->user()->id;
        $request->validate(['all' => 'sometimes|boolean', 'kind' => 'required_unless:all,1|string|max:25',
            'event' => 'required_unless:all,1|integer|min:1']);
        $params = [$id, $id];
        $filter = '';
        if (!$request->boolean('all')) {
            $filter = 'AND kind = ? AND event = ?';
            array_push($params, $request->kind, $request->integer('event'));
        }
        $source = $this->notificationSource();
        DB::statement("$source INSERT INTO notification_reads (user_id, kind, event)
            SELECT ?, kind, event FROM visible WHERE NOT is_read $filter ON CONFLICT DO NOTHING", $params);

        return response()->json(['read' => true])->header('X-Activity', \App\Services\SocialActivity::signal([$id]));
    }

    private function notificationSource(): string
    {
        return <<<'SQL'
            WITH viewer AS (SELECT ?::bigint AS uid), events AS (
                SELECT CASE WHEN parent.user_id = uid THEN 'reply' ELSE 'comment' END AS kind,
                       c.id AS event, c.created_at AS happened, c.user_id AS actor, c.post_id, c.id AS comment_id, NULL::text AS badge
                FROM post_comments c JOIN posts p ON p.id = c.post_id
                LEFT JOIN post_comments parent ON parent.id = c.parent_id CROSS JOIN viewer
                WHERE (p.user_id = uid OR parent.user_id = uid) AND c.user_id IS DISTINCT FROM uid
                UNION ALL
                SELECT 'post_like', l.id, l.created_at, l.user_id, p.id, NULL, NULL
                FROM post_likes l JOIN posts p ON p.id = l.post_id CROSS JOIN viewer
                WHERE p.user_id = uid AND l.user_id IS DISTINCT FROM uid
                UNION ALL
                SELECT 'comment_like', l.id, l.created_at, l.user_id, c.post_id, c.id, NULL
                FROM comment_likes l JOIN post_comments c ON c.id = l.comment_id CROSS JOIN viewer
                WHERE c.user_id = uid AND l.user_id IS DISTINCT FROM uid
                UNION ALL
                SELECT 'mention', t.id, CASE WHEN t.comment_id IS NULL THEN p.created_at ELSE c.created_at END,
                    CASE WHEN t.comment_id IS NULL THEN p.user_id ELSE c.user_id END, p.id,t.comment_id,NULL
                FROM mentions t JOIN posts p ON p.id=t.post_id LEFT JOIN post_comments c ON c.id=t.comment_id CROSS JOIN viewer
                WHERE t.user_id=uid
                UNION ALL
                SELECT 'warning',w.id,w.reviewed_at,NULL,NULL,NULL,w.warning_number::text
                FROM content_reports w CROSS JOIN viewer WHERE w.author_id=uid AND w.decision='warn'
                UNION ALL
                SELECT 'badge',ub.id,ub.earned_at,NULL,NULL,NULL,b.name
                FROM user_badges ub JOIN badges b ON b.id=ub.badge_id CROSS JOIN viewer WHERE ub.user_id=uid
                UNION ALL
                SELECT 'friend_request', f.id, f.created_at, f.sender_id, NULL, NULL, NULL
                FROM friendships f CROSS JOIN viewer WHERE f.recipient_id=uid AND f.accepted_at IS NULL
                UNION ALL
                SELECT 'friend_accept', f.id, f.accepted_at, f.recipient_id, NULL, NULL, NULL
                FROM friendships f CROSS JOIN viewer WHERE f.sender_id=uid AND f.accepted_at IS NOT NULL
                UNION ALL
                SELECT 'club_invite', i.id, i.created_at, i.sender_id, NULL, NULL, club.name
                FROM club_pending i JOIN clubs club ON club.id=i.club_id CROSS JOIN viewer
                WHERE i.user_id=uid AND i.kind='invite'
            ), visible AS (
                SELECT (r.user_id IS NOT NULL) AS is_read,e.kind,e.event,e.happened,e.post_id,e.comment_id,e.badge,p.post_type AS channel, inv.club_id,
                    CASE WHEN e.kind IN ('friend_request','friend_accept') THEN e.actor END AS friend_id,
                    CASE WHEN (p.is_anonymous OR p.post_type='confession') AND p.user_id=e.actor THEN 'Ẩn danh'
                         ELSE coalesce(u.username,'Khách') END AS actor
                FROM events e CROSS JOIN viewer
                LEFT JOIN club_pending inv ON e.kind='club_invite' AND inv.id=e.event
                LEFT JOIN notification_reads r ON r.user_id=uid AND r.kind=e.kind AND r.event=e.event
                LEFT JOIN posts p ON p.id=e.post_id LEFT JOIN users u ON u.id=e.actor
                WHERE (p.status='published' AND NOT EXISTS (SELECT 1 FROM post_comments hidden WHERE hidden.id=e.comment_id AND hidden.deleted_at IS NOT NULL))
                   OR e.kind IN ('warning','badge','club_invite','friend_request','friend_accept')
            )
        SQL;
    }

    public function messages(Request $request)
    {
        $messages = $this->incoming($request->user()->id)
            ->join('users as u', 'u.id', '=', 'm.sender_id')
            ->join('conversations as c', 'c.id', '=', 'm.conversation_id')
            ->selectRaw('m.id, m.content, m.created_at, m.sender_id, u.username, c.name, (CASE WHEN cm.read_message_id IS NULL THEN cm.last_read_at IS NULL OR m.created_at > cm.last_read_at ELSE m.id > cm.read_message_id END) AS unread')
            ->orderByDesc('m.created_at')->orderByDesc('m.id')->paginate(20);

        return response()->json($messages)->header('Cache-Control', 'private, no-store');
    }

    private function rooms(int $user)
    {
        return DB::table('conversation_members as me')
            ->join('conversations as c', 'c.id', '=', 'me.conversation_id')
            ->join('conversation_members as peer', 'peer.conversation_id', '=', 'c.id')
            ->where('me.user_id', $user)->where('peer.user_id', '<>', $user)
            ->where('c.type', 'private')
            ->whereRaw('(select count(*) from conversation_members cm where cm.conversation_id = c.id) = 2');
    }

    private function people(int $user)
    {
        return DB::table('users as u')->leftJoin('user_profiles as p', 'p.user_id', '=', 'u.id')
            ->where('u.status', 'active')->where('u.id', '<>', $user)
            ->select('u.id', 'u.username', 'p.avatar', 'p.full_name');
    }

    public function presence(Request $request)
    {
        $request->validate(['ids' => ['required', 'string', 'regex:/^[0-9]{1,10}(,[0-9]{1,10}){0,99}$/D']]);
        $user = (int) $request->user()->id;
        $ids = array_map('intval', explode(',', $request->query('ids')));
        $blocked = DB::table('message_blocks')->where('user_id', $user)->orWhere('peer_id', $user)
            ->selectRaw('CASE WHEN user_id = ? THEN peer_id ELSE user_id END AS other_id', [$user])->pluck('other_id')->all();
        $visible = array_unique(array_diff(array_map(fn ($id) => $id ?: $user, $ids), $blocked));
        $heartbeat = $request->header('X-Presence-Heartbeat') === '1';
        if ($heartbeat) {
            LiveUpdates::heartbeat($user);
        }
        $online = LiveUpdates::online(array_values($visible));
        // A verified heartbeat is immediate proof of activity for the caller only.
        if ($heartbeat) {
            $online[$user] = true;
        }
        $active = array_values(array_filter($ids, fn ($id) => $online[$id ?: $user] ?? false));

        return response()->json($active)->header('Cache-Control', 'private, no-store')
            ->header('X-Presence-Heartbeat', $heartbeat ? 'accepted' : 'absent');
    }

    public function chats(Request $request)
    {
        $user = $request->user()->id;
        $request->validate(['q' => 'nullable|string|max:50']);
        $people = $this->people($user);
        if ($request->filled('q')) {
            $term = '%'.addcslashes($request->input('q'), '\\%_').'%';
            $people->where(fn ($q) => $q->where('u.username', 'ilike', $term)->orWhere('p.full_name', 'ilike', $term))
                ->orderBy('u.username')->limit(30);
        } else {
            $rooms = $this->rooms($user)->select('peer.user_id', 'me.last_read_at', 'me.read_message_id', 'me.joined_at', 'c.id');
            $latest = DB::table('messages')->whereColumn('conversation_id', 'r.id')
                ->whereColumn('created_at', '>=', 'r.joined_at')->orderByDesc('id')->limit(1);
            $people->joinSub($rooms, 'r', 'r.user_id', '=', 'u.id')->joinLateral($latest, 'm')
                ->addSelect('m.content', 'm.created_at', 'm.sender_id')
                ->selectRaw('(select count(*) from messages x where x.conversation_id = r.id
                    and x.sender_id <> ? and x.created_at >= r.joined_at
                    and (CASE WHEN r.read_message_id IS NULL THEN r.last_read_at is null or x.created_at > r.last_read_at ELSE x.id > r.read_message_id END)) as unread', [$user])
                ->orderByDesc('m.id');
        }

        $peers = $people->get();
        $roles = DB::table('user_roles as ur')->join('roles as r', 'r.id', '=', 'ur.role_id')
            ->whereIn('ur.user_id', $peers->pluck('id'))->get(['ur.user_id', 'r.name'])->groupBy('user_id');
        $online = [];
        if ($peers->isNotEmpty()) {
            $blocked = DB::table('message_blocks')->where('user_id', $user)->orWhere('peer_id', $user)
                ->selectRaw('CASE WHEN user_id = ? THEN peer_id ELSE user_id END AS other_id', [$user])->pluck('other_id');
            $online = LiveUpdates::online($peers->pluck('id')->diff($blocked)->values()->all());
        }
        foreach ($peers as $peer) {
            $peer->online = $online[$peer->id] ?? false;
            $peer->role_label = \App\Services\Access::displayRole($roles->get($peer->id, collect())->pluck('name'));
        }

        $club = ClubChatController::peer($user);
        if ($club && mb_stripos($club->full_name, trim((string) $request->input('q'))) !== false) $peers->prepend($club);

        return response()->json($peers)->header('Cache-Control', 'private, no-store');
    }

    public function history(Request $request, int $id)
    {
        $request->validate(['before' => 'nullable|integer|min:1']);
        $user = $request->user()->id;
        $peer = $this->people($user)->where('u.id', $id)->first();
        abort_unless($peer, 404);
        $peer->role_label = \App\Services\Access::displayRole(\App\Services\Access::roles($id));
        $peer->blocked = DB::table('message_blocks')->where(['user_id'=>$user,'peer_id'=>$id])->exists();
        $peer->restricted = $peer->blocked || DB::table('message_blocks')->where(['user_id'=>$id,'peer_id'=>$user])->exists();
        $peer->online = !$peer->restricted
            && (LiveUpdates::online([$id])[$id] ?? false);
        $rows = $this->rooms($user)->where('peer.user_id', $id)
            ->join('messages as m', 'm.conversation_id', '=', 'c.id')
            ->whereColumn('m.created_at', '>=', 'me.joined_at')
            ->when($request->filled('before'), fn ($q) => $q->where('m.id', '<', $request->integer('before')))
            ->leftJoin('board_games as g', 'g.message_id', '=', 'm.id')
            ->select('m.id', 'm.content', 'm.sender_id', 'm.created_at', 'g.id as game_id', 'g.kind', 'g.minutes', 'g.status as game_status')
            ->selectRaw('(CASE WHEN peer.read_message_id IS NULL THEN peer.last_read_at >= m.created_at ELSE peer.read_message_id >= m.id END) AS seen')
            ->orderByDesc('m.id')->limit(21)->get();

        return response()->json(['peer' => $peer, 'items' => $rows->take(20)->reverse()->values(),
            'more' => $rows->count() > 20])->header('Cache-Control', 'private, no-store');
    }

    public function readChat(Request $request, int $id)
    {
        $user = $request->user()->id;
        $request->validate(['message' => 'required|integer|min:1']);
        $row = $this->rooms($user)->where('peer.user_id', $id)
            ->join('messages as m', 'm.conversation_id', '=', 'c.id')
            ->whereColumn('m.created_at', '>=', 'me.joined_at')
            ->where('m.id', $request->integer('message'))->where('m.sender_id', $id)
            ->first(['me.id', 'm.created_at']);
        abort_unless($row, 404);
        DB::table('conversation_members')->where('id', $row->id)
            ->where(fn ($q) => $q->whereNull('read_message_id')->orWhere('read_message_id', '<', $request->integer('message')))
            ->update(['last_read_at' => $row->created_at, 'read_message_id' => $request->integer('message')]);

        return response()->json(['read' => true])
            ->header('X-Activity', \App\Services\SocialActivity::signal([$id]));
    }

    public function send(Request $request, int $id)
    {
        $sender = $request->user()->id;
        abort_if($sender === $id, 422);
        $request->validate(['minutes'=>\App\Services\BoardClock::RULE, 'game' => 'sometimes|in:chess,caro', 'content' => 'required_without:game|string|max:3000']);
        $minutes = $request->integer('minutes',10);
        $game = $request->input('game');
        $content = $game ? 'Mời bạn chơi '.($game === 'chess' ? 'Cờ vua' : 'Caro') : $request->input('content');

        $friendInvite = $game && $request->boolean('friend_invite');
        $gameId = DB::transaction(function () use ($sender, $id, $content, $game, $friendInvite, $minutes) {
            // Lock both accounts in a stable order so concurrent sends share one room.
            $members = DB::table('users')->whereIn('id', [$sender, $id])->where('status', 'active')
                ->orderBy('id')->lockForUpdate()->pluck('id');
            abort_unless($members->count() === 2, 404);
            abort_if(DB::table('message_blocks')->whereIn('user_id',$members)->whereIn('peer_id',$members)->exists(),403);
            if ($friendInvite && !DB::table('friendships')->whereIn('sender_id',$members)
                ->whereIn('recipient_id',$members)->whereNotNull('accepted_at')->exists()) {
                throw \Illuminate\Validation\ValidationException::withMessages(['game'=>'Hai bạn cần kết bạn trước khi gửi lời mời này.']);
            }
            $room = DB::table('conversations as c')
                ->join('conversation_members as m', 'c.id', '=', 'm.conversation_id')
                ->where('c.type', 'private')->groupBy('c.id')
                ->havingRaw('COUNT(*) = 2 AND MIN(m.user_id) = ? AND MAX(m.user_id) = ?', $members->all())
                ->value('c.id');
            $now = now();
            if (!$room) {
                $room = DB::table('conversations')->insertGetId(['type' => 'private', 'created_at' => $now, 'updated_at' => $now]);
                foreach ($members as $member) {
                    DB::table('conversation_members')->insert(['conversation_id' => $room, 'user_id' => $member, 'joined_at' => $now]);
                }
            }
            $message = DB::table('messages')->insertGetId([
                'conversation_id' => $room, 'sender_id' => $sender, 'message_type' => 'text',
                'content' => $content, 'created_at' => $now,
            ]);
            if ($game) {
                \App\Services\RoomPresence::prune('board');
                if (DB::table('board_games')->whereIn('host_id', $members)->whereIn('guest_id', $members)
                    ->where('kind', $game)->whereIn('status', ['waiting','playing'])->exists()) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['game' => 'Hai bạn đang có lời mời hoặc ván chưa kết thúc. Hãy mở lại trong mục Giải trí.']);
                }

                return DB::table('board_games')->insertGetId(['room_due'=>now()->timestamp+600,'minutes'=>$minutes,'host_ms'=>$minutes*60000,'guest_ms'=>$minutes*60000,'host_id' => $sender, 'guest_id' => $id, 'message_id' => $message, 'kind' => $game]);
            }
        });

        return response()->json($gameId ? ['sent' => true, 'game_id' => $gameId] : ['sent' => true], 201)->header('X-Activity', \App\Services\SocialActivity::signal([$id, $sender]));
    }

    public function markRead(Request $request)
    {
        $id = $request->user()->id;
        $latest = $this->incoming($id)->selectRaw('m.conversation_id, max(m.created_at) AS latest, max(m.id) AS latest_id')
            ->groupBy('m.conversation_id');
        DB::table('conversation_members as member')->joinSub($latest, 'recent', 'recent.conversation_id', '=', 'member.conversation_id')
            ->where('member.user_id', $id)
            ->updateFrom(['read_message_id' => DB::raw('GREATEST(member.read_message_id, recent.latest_id)'), 'last_read_at' => DB::raw('GREATEST(member.last_read_at, recent.latest)')]);

        return response()->json(['read' => true]);
    }
}
