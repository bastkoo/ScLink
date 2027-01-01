<?php

namespace App\Http\Controllers;

use App\Services\Access;
use App\Services\SocialActivity;
use App\Services\WolfGame;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WolfController extends Controller
{
    private function club(int $user): ?int
    {
        return DB::table('club_members')->where('user_id',$user)->value('club_id');
    }

    private function seats(int $room)
    {
        return DB::table('wolf_seats')->where('room_id',$room);
    }

    public static function settleEnded(?int $id=null): void
    {
        $due=DB::table('wolf_rooms')->where('phase','end')
            ->whereRaw("coalesce((state->>'until')::bigint,0)<=?",[now()->getTimestampMs()]);
        if ($id) $due->where('id',$id);
        foreach ($due->pluck('id') as $room) {
            DB::transaction(function () use ($due,$room) {
                $query=(clone $due)->where('id',$room);
                $row=$query->lockForUpdate()->first();
                if (!$row) return;
                $state=json_decode($row->state,true);
                $seats=DB::table('wolf_seats')->where('room_id',$room);
                $keep=$seats->pluck('user_id')->filter(fn($uid)=>$state['ready'][$uid]??false)->values()->all();
                if (!$keep) {
                    $query->delete();
                    return;
                }
                $seats->whereNotIn('user_id',$keep)->delete();
                $game=new WolfGame(['seen'=>array_fill_keys($keep,now()->timestamp),'serial'=>$state['serial']+1]);
                $tabs=array_intersect_key(json_decode($row->room_tabs,true),array_flip($keep));
                $query->update(['room_tabs'=>json_encode($tabs),'room_due'=>$tabs?min(array_map('min',$tabs)):now()->timestamp+600,'host_id'=>in_array($row->host_id,$keep,true)?$row->host_id:$keep[0],
                    'phase'=>'lobby','state'=>json_encode($game->s),'updated_at'=>now()]);
            });
        }
    }

    private function canObserve(int $me): bool
    {
        return request()->user()->status==='active' && Access::roles($me)->intersect(['super_admin','wolf_observer'])->isNotEmpty();
    }

    public function read(Request $request, ?int $id=null)
    {
        $me=$request->user()->id;
        if ($id && $request->boolean('voice_check')) {
            // Voice leases need no participant profiles, chat, or write lock.
            $row=DB::table('wolf_rooms as r')->join('wolf_seats as s','s.room_id','=','r.id')
                ->where('r.id',$id)->where('s.user_id',$me)
                ->selectRaw("r.club_id,r.phase,r.state->'roles' as roles,r.state->'dead' as dead,
                    r.state->>'next' as next,r.state->>'serial' as serial,r.state->>'until' as deadline")->first();
            abort_unless($row,403);
            if ($row->club_id && $row->phase==='lobby') abort_unless($this->club($me)===$row->club_id,403);
            $game=new WolfGame(['phase'=>$row->phase,'roles'=>json_decode($row->roles,true),
                'dead'=>json_decode($row->dead,true),'next'=>$row->next,'serial'=>(int)$row->serial,'until'=>(int)$row->deadline]);
            $grant=array_intersect_key($game->view($me,[]),array_flip(['me','phase','serial','voice','channel','left']));
            return response()->json(['id'=>$id]+$grant)->header('Cache-Control','no-store');
        }
        \App\Services\RoomPresence::prune('wolf',$id);
        self::settleEnded($id);
        if ($id) return $this->room($me,$id,[], $request->boolean('watch'),$request->boolean('observe'));
        $club=$this->club($me);
        $monitor=$this->canObserve($me);
        $rooms=DB::table('wolf_rooms as r')->join('users as u','u.id','=','r.host_id')
            ->when(!$monitor,fn($query)=>$query->where('r.phase','lobby')->where(fn($q)=>$q->whereNull('r.club_id')->orWhere('r.club_id',$club)))
            ->selectRaw('r.id, r.phase, r.club_id, u.username, (select count(*) from wolf_seats s where s.room_id=r.id) as total')
            ->orderByDesc('r.id')->limit(40)->get();
        $mine=DB::table('wolf_seats')->where('user_id',$me)->value('room_id');
        return response()->json(compact('club','rooms','mine','monitor'))->header('Cache-Control','no-store');
    }

    public function write(Request $request, ?int $id=null)
    {
        $me=$request->user()->id;
        $data=$request->validate(['action'=>'required|in:create,join,start,leave,chat,act,ready,unready,kick',
            'club'=>'sometimes|boolean','content'=>'required_if:action,chat|string|max:400',
            'type'=>'required_if:action,act|string|max:15','target'=>'required_if:action,act,kick|integer|min:1',
            'second'=>'sometimes|integer|min:0','serial'=>'required_if:action,act,ready,unready,kick|integer|min:0']);
        $enter=in_array($data['action'],['create','join'],true);
        \App\Services\RoomPresence::prune('wolf',$enter?null:$id);
        if ($enter) self::settleEnded();
        if ($id) return $this->room($me,$id,$data,false,$data['action']==='kick');
        WolfGame::check($data['action']==='create');
        $notify=[];
        $room=DB::transaction(function () use ($me,$request,&$notify) {
            $club=$request->boolean('club')?$this->club($me):null;
            abort_if($request->boolean('club') && !$club,403);
            $room=DB::table('wolf_rooms')->insertGetId(['room_due'=>now()->timestamp+($club?600:150),'club_id'=>$club,'host_id'=>$me,'state'=>json_encode((new WolfGame(['seen'=>[$me=>now()->timestamp]]))->s),'updated_at'=>now()]);
            $this->join($me,$room);
            if ($club) {
                DB::table('club_messages')->insert(['club_id'=>$club,'wolf_id'=>$room,'sender_id'=>$me,'content'=>'Mời CLB chơi Ma Sói · Phòng #'.$room]);
                $notify=DB::table('club_members')->where('club_id',$club)->pluck('user_id')->all();
            }
            return $room;
        });
        $response=response()->json(['id'=>$room],201);
        if ($notify) $response->header('X-Activity',SocialActivity::signal($notify));
        return $response;
    }

    private function join(int $me,int $room): void
    {
        WolfGame::check(DB::table('wolf_seats')->insertOrIgnore(['user_id'=>$me,'room_id'=>$room])===1,
            'Bạn đang ở một phòng khác. Hãy quay lại phòng đó trước.');
    }

    private function room(int $me,int $id,array $data=[],bool $watch=false,bool $observe=false)
    {
        return DB::transaction(function () use ($me,$id,$data,$watch,$observe) {
            if ($observe) abort_unless($this->canObserve($me),403);
            $row=DB::table('wolf_rooms')->where('id',$id);
            $r=$row->lockForUpdate()->first();
            if (!$r && $watch) return response()->json(['leftRoom'=>true]);
            abort_unless($r,404);
            $game=new WolfGame(json_decode($r->state,true));
            $members=$this->seats($id)->pluck('user_id')->all();
            $inside=in_array($me,$members,true);
            $action=$data['action']??'';
            $dirty=false;
            if ($observe) abort_if($inside,403);
            if ($r->phase==='lobby' && ($inside || $action==='join')) {
                abort_unless(!$r->club_id || $this->club($me)===$r->club_id,403);
                $now=now()->timestamp;
                $seen=&$game->s['seen'];
                if ($now-($seen[$me]??0)>=10) {
                    $seen[$me]=$now;
                    $dirty=true;
                }
                $tabs=json_decode($r->room_tabs,true);
                foreach ($members as $player) {
                    if (isset($tabs[$player])) continue;
                    if ($now-($seen[$player]??$now)<90) continue;
                    $this->seats($id)->where('user_id',$player)->delete();
                    unset($seen[$player]);
                    $members=array_values(array_diff($members,[$player]));
                    $dirty=true;
                }
                if (!in_array($r->host_id,$members,true)) {
                    $r->host_id=$members[0]??$me;
                    $row->update(['host_id'=>$r->host_id]);
                }
            }
            if (!$inside && !$observe) {
                if ($watch) return response()->json(['leftRoom'=>true]);
                abort_unless(!$r->club_id || $this->club($me)===$r->club_id,403);
                if (!$action) return response()->json(['preview'=>true,'phase'=>$r->phase,'total'=>count($members)])->header('Cache-Control','no-store');
                abort_unless($action==='join',403);
                WolfGame::check($r->phase==='lobby' && count($members)<15,'Phòng đã đầy hoặc đã bắt đầu.');
                WolfGame::check(empty($game->s['removed'][$me]),'Bạn đã bị mời ra khỏi phòng này.');
                $this->join($me,$id);
                $members[]=$me;
            }
            $game->advance();
            $s=&$game->s;
            if (in_array($action,['kick','leave'],true)) {
                $sessions=json_decode($r->room_tabs,true);
                unset($sessions[$action==='kick'?(int)$data['target']:$me]);
                $row->update(['room_tabs'=>json_encode($sessions),'room_due'=>$sessions?min(array_map('min',$sessions)):now()->timestamp+600]);
            }
            if ($action==='kick') {
                $target=(int)$data['target'];
                WolfGame::check(in_array($target,$members,true) && $s['serial']===(int)$data['serial'],'Phòng đã thay đổi. Hãy thử lại.');
                $this->seats($id)->where('user_id',$target)->delete();
                $members=array_values(array_diff($members,[$target]));
                if (!$members) {
                    $row->delete();
                    return response()->json(['leftRoom'=>true]);
                }
                if ($r->host_id===$target) {
                    $r->host_id=$members[0];
                    $row->update(['host_id'=>$r->host_id]);
                }
                $game->removePlayer($target);
            }
            if ($action==='leave') {
                WolfGame::check(in_array($s['phase'],['lobby','end'],true),'Ván đang diễn ra. Bạn có thể quay lại phòng khi cần.');
                $this->seats($id)->where('user_id',$me)->delete();
                $members=array_values(array_diff($members,[$me]));
                if (!$members && !$r->club_id) $row->delete();
                elseif ($members && $r->host_id===$me) $row->update(['host_id'=>$members[0]]);
                return response()->json(['leftRoom'=>true]);
            }
            if (in_array($action,['ready','unready'],true)) {
                WolfGame::check($s['phase']==='end' && $s['until']>now()->getTimestampMs()
                    && $s['serial']===(int)$data['serial'],'Đã hết thời gian sẵn sàng.');
                $s['ready'][$me]=$action==='ready';
            }
            if ($action==='start') {
                abort_unless($r->host_id===$me,403);
                $game->start($members);
            }
            if ($action==='chat' && isset($data['serial'])) WolfGame::check((int)$data['serial']===$s['serial'],'Lượt đã thay đổi, hãy kiểm tra kênh chat.');
            if ($action==='chat') $game->chat($me,$data['content']);
            if ($action==='act') $game->act($me,$data['type'],(int)$data['target'],(int)($data['second']??0),(int)$data['serial']);
            if ($dirty || $action || $s['phase']!==$r->phase || (!$observe && $r->updated_at<now()->subMinute()->toDateTimeString())) {
                $row->update(['phase'=>$s['phase'],'state'=>json_encode($s),'updated_at'=>now()]);
            }
            $ids=$members;
            $players=DB::table('users as u')->leftJoin('user_profiles as p','p.user_id','=','u.id')
                ->whereIn('u.id',$ids)->orderBy('u.id')->selectRaw("u.id,coalesce(nullif(p.full_name,''),u.username) as name,p.avatar")->get()->all();
            $view=$game->view($me,$players);
            if ($observe) {
                $view['observer']=true;
                $view['voice']=false;
                $view['channel']=null;
                $view['choices']=(object)[];
            }
            return response()->json(['id'=>$id,'host'=>$r->host_id,'club'=>$r->club_id]+$view)->header('Cache-Control','no-store');
        });
    }
}
