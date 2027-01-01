<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

final class RoomPresence
{
    public static function prune(?string $kind=null, ?int $id=null): void
    {
        foreach (['board'=>'board_games','wolf'=>'wolf_rooms'] as $type=>$table) {
            if ($kind && $kind!==$type) continue;
            $due=DB::table($table)->where('room_due','<=',now()->timestamp);
            if ($id) $due->where('id',$id);
            foreach ($due->orderBy('room_due')->limit(100)->pluck('id') as $key) {
                self::sync($type,$key);
            }
        }
    }

    public static function sync(string $kind,int $id,?int $user=null,string $tab='',bool $leave=false): bool
    {
        return DB::transaction(function () use ($kind,$id,$user,$tab,$leave) {
            $wolf=$kind==='wolf';
            $row=DB::table($wolf?'wolf_rooms':'board_games')->where('id',$id);
            $r=$row->lockForUpdate()->first();
            if (!$r) return false;
            $now=now()->timestamp;
            $invite=$wolf?$r->club_id!==null:$r->message_id!==null;
            $tabs=json_decode($r->room_tabs,true);
            $patch=[];
            // A match is created before both browsers have followed the redirect.
            if (!$tabs && !$invite && !$wolf && $r->room_due>$now && $r->status==='playing') {
                $tabs=array_fill_keys([$r->host_id,$r->guest_id],['joining'=>$now+15]);
            }
            if ($r->room_due<=$now) {
                foreach ($tabs as $uid=>$sessions) {
                    $tabs[$uid]=array_filter($sessions,fn($expiry)=>$expiry>$now);
                    if (!$tabs[$uid]) unset($tabs[$uid]);
                }
                if (!$tabs) {
                    $row->delete();
                    return false;
                }
                $expired=array_diff(array_keys(json_decode($r->room_tabs,true)),array_keys($tabs));
                if ($expired && $wolf && $r->phase==='lobby') {
                    $game=new WolfGame(json_decode($r->state,true));
                    $seats=DB::table('wolf_seats')->where('room_id',$id);
                    foreach ($expired as $uid) {
                        if (!(clone $seats)->where('user_id',$uid)->delete()) continue;
                        unset($game->s['seen'][$uid]);
                    }
                    $host=$seats->orderBy('user_id')->value('user_id');
                    if (!$host) {
                        $row->delete();
                        return false;
                    }
                    if (in_array($r->host_id,$expired)) $patch['host_id']=$host;
                    $patch['state']=json_encode($game->s);
                    $patch['phase']=$game->s['phase'];
                }
                // A disconnected player keeps their seat and role while a match is in progress.
            }
            $member=$user && ($wolf
                ? DB::table('wolf_seats')->where(['room_id'=>$id,'user_id'=>$user])->exists()
                : in_array($user,[$r->host_id,$r->guest_id],true));
            if ($member) {
                if (!$leave) unset($tabs[$user]['joining']);
                if ($leave && isset($tabs[$user][$tab])) {
                    $tabs[$user][$tab]=$now+($invite?600:6);
                } elseif (!$leave) {
                    // Suspended browsers may not deliver pagehide. Keep a longer lease for invitations.
                    $tabs[$user][$tab]=$now+($invite?600:150);
                    arsort($tabs[$user]);
                    $tabs[$user]=array_slice($tabs[$user],0,16,true);
                }
            }
            if ($tabs) {
                $patch['room_tabs']=json_encode($tabs);
                $patch['room_due']=min(array_map('min',$tabs));
                $row->update($patch);
            }
            return (bool)$member;
        },3);
    }
}
