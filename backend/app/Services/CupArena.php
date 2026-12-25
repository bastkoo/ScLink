<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CupArena
{
    private const COUNTDOWN_MS = 3000;

    private static function entries(int $id)
    {
        return DB::table('cup_entries')->where('competition_id', $id);
    }

    public static function settle(?int $user = null): void
    {
        $ids = DB::table('competitions as c')->where('format','cup')->whereIn('status',['open','ongoing','finished'])
            ->whereNull('prizes_paid_at')->where('end_at','<=',now('UTC'))
            ->when($user, fn($q)=>$q->whereExists(fn($s)=>$s->selectRaw('1')->from('cup_entries as e')
                ->whereColumn('e.competition_id','c.id')->where('e.user_id',$user)))
            ->pluck('id');
        foreach ($ids as $id) {
            self::state($id, null);
        }
    }

    public static function shelf(int $user)
    {
        self::settle($user);

        return ReadCache::get('shelf', 'cups:'.$user, 1800, fn () => DB::table('cup_entries as e')->join('competitions as c','c.id','=','e.competition_id')
            ->where(['e.user_id'=>$user,'e.status'=>'winner'])->latest('c.end_at')
            ->get(['c.id','c.title','c.season','c.trophy'])
            ->concat(DB::table('cup_gifts')->where('user_id',$user)->latest('id')
                ->select('id','title','season','trophy')->selectRaw('true as gift')->get()));
    }

    private static function players($entries)
    {
        return $entries->join('users as u','u.id','=','cup_entries.user_id')
            ->leftJoin('user_profiles as p','p.user_id','=','u.id')
            ->get(['u.id','u.username','p.avatar']);
    }

    public static function standings(int $id, int $stage, int $uid): array
    {
        $room = self::entries($id)->where(['stage'=>$stage, 'user_id'=>$uid])
            ->whereIn('status',['passed','lost','winner'])->value('room_id');
        abort_unless($room, 404);

        $rows = DB::table('cup_entries as e')
            ->join('users as u','u.id','=','e.user_id')
            ->leftJoin('user_profiles as p','p.user_id','=','e.user_id')
            ->where('e.room_id',$room)
            ->orderByDesc('e.top_one')->orderByDesc('e.score')->orderBy('e.spent_ms')->orderBy('e.user_id')
            ->get(['e.user_id as id','u.username','p.avatar','e.score','e.spent_ms','e.status','e.top_one']);
        return ['rows'=>$rows,'me'=>$uid];
    }

    public static function state(int $id, ?int $uid, array $input = []): array
    {
        return DB::transaction(function () use ($id,$uid,$input) {
            // All room transitions and award decisions share this contest lock.
            $race = DB::table('competitions')->where('format','cup')->whereIn('status',['open','ongoing','finished'])
                ->lockForUpdate()->find($id);
            abort_unless($race,404);
            $now = now('UTC')->getTimestampMs();
            $start = Carbon::parse($race->start_at,'UTC')->getTimestampMs();
            $end = Carbon::parse($race->end_at,'UTC')->getTimestampMs();
            $ended = $now >= $end || $race->status === 'finished';
            $live = ! $ended && $now >= $start;
            $action = $input['action'] ?? 'state';
            $result = ['race'=>array_intersect_key((array)$race,array_flip(['id','title','description','season','trophy','cup_sch','cup_beans','cup_minutes','cup_rules','room_size_1','room_size_2','room_size_3'])),
                'start'=>$start,'end'=>$end,'now'=>$now,'ended'=>$ended,'signedIn'=>(bool)$uid];
            $mine = fn()=>self::entries($id)->where('user_id',$uid)->orderByDesc('stage')->first();
            if ($ended && ! $race->prizes_paid_at) {
                self::close($race,$end);
            }
            if ($live && $uid) {
                $entry = $mine();
                $stage = (int) ($input['stage'] ?? 1);
                if ($action === 'cancel' && $entry?->status === 'waiting' && $entry->stage === $stage) {
                    self::entries($id)->where(['user_id'=>$uid,'stage'=>$stage,'status'=>'waiting'])->delete();
                    LiveUpdates::arena($id, self::entries($id)->where(['stage'=>$stage,'status'=>'waiting'])->where('seen_ms','>=',$now-12000)->pluck('user_id')->all());
                    $entry = $mine();
                }
                $eligible = ! $entry ? 1 : ($entry->status === 'passed' ? $entry->stage+1 : null);
                if ($action === 'join' && $eligible === $stage) {
                    if ($stage === 1 && self::entries($id)->where('stage',1)->count() >= $race->max_participants) {
                        throw ValidationException::withMessages(['cup'=>'Đấu trường đã đủ người tham gia.']);
                    }
                    DB::table('cup_entries')->insert(['competition_id'=>$id,'user_id'=>$uid,'stage'=>$stage,'status'=>'waiting','seen_ms'=>$now]);
                    $entry = $mine();
                }
                if ($entry && in_array($entry->status,['waiting','playing'])) {
                    if ($entry->status === 'waiting' && $entry->seen_ms < $now-2000) {
                        self::entries($id)->where(['user_id'=>$uid,'stage'=>$entry->stage])->update(['seen_ms'=>$now]);
                    }
                    if ($entry->status === 'playing') {
                        $room = DB::table('cup_rooms')->find($entry->room_id);
                        self::advance($room,$now,$uid,$input);
                        $entry = $mine();
                    }
                    if ($entry->status === 'waiting') {
                        $pool = self::entries($id)->where(['stage'=>$entry->stage,'cup_entries.status'=>'waiting'])->where('seen_ms','>=',$now-12000);
                        $size = $race->{'room_size_'.$entry->stage};
                        $players = (clone $pool)->inRandomOrder()->limit($size)->pluck('user_id');
                        if ($players->count() === $size) {
                            $room = DB::table('cup_rooms')->insertGetId(['competition_id'=>$id,'stage'=>$entry->stage,'opened_ms'=>$now+self::COUNTDOWN_MS]);
                            $pool->whereIn('user_id',$players)->update(['room_id'=>$room,'status'=>'playing']);
                            LiveUpdates::arena($id, $players->all());
                        }
                        $result['queued'] = $players->count();
                        if ($players->count() < $size) {
                            $result['lobby'] = LiveUpdates::lobby($id, $entry->stage, $players->all(),
                                fn () => self::players($pool->orderBy('cup_entries.user_id')))
                                ->sortByDesc(fn ($player) => $player->id === $uid)->values();
                            if ($action === 'join') {
                                LiveUpdates::arena($id, $players->all());
                            }
                        }
                    }
                }
            }
            $result['stages'] = $uid ? self::entries($id)->where('user_id',$uid)->orderBy('stage')
                ->get(['stage','status','score','spent_ms','top_one']) : [];
            $entry = $uid ? $mine() : null;
            if ($entry && $entry->status==='playing') {
                $room = DB::table('cup_rooms')->find($entry->room_id);
                $questions = self::questions($room);
                $q = $questions[$room->position];
                $answered = DB::table('cup_answers')->where(['room_id'=>$room->id,'question_id'=>$q->id]);
                $result['room'] = [
                    'id'=>$room->id,'number'=>$room->position+1,'total'=>$questions->count(),
                    'opens'=>$room->opened_ms,'until'=>min($end,$room->opened_ms+$q->time_seconds*1000),
                    'members'=>self::players(DB::table('cup_entries')->where('room_id',$room->id)->orderBy('cup_entries.user_id')),
                    'answered'=>$answered->pluck('user_id'),
                ];
                if ($now >= $room->opened_ms && ! $result['room']['answered']->contains($uid)) {
                    $result['question'] = ['id'=>$q->id,'text'=>$q->question_text,'points'=>$q->points,
                        'options'=>DB::table('competition_options')->where('question_id',$q->id)->orderBy('option_label')
                            ->get(['id','option_label','option_text'])];
                }
                // Do not reveal the correctness of the current response.
                $result['stages']->last()->score = null;
            }
            if ($ended || $entry?->status === 'winner' || ($entry?->stage===3 && $entry->status==='lost')) {
                $result['winners'] = self::entries($id)->join('users','users.id','=','cup_entries.user_id')
                    ->where('cup_entries.status','winner')->when(! $ended,fn($q)=>$q->where('room_id',$entry->room_id))
                    ->orderBy('room_id')->get(['user_id','username','score','spent_ms']);
            }

            return $result;
        },3);
    }

    private static function questions($room)
    {
        return DB::table('competition_questions')->where(['competition_id'=>$room->competition_id,'stage'=>$room->stage])
            ->when($room->question_ids, fn($q)=>$q->whereIn('id',json_decode($room->question_ids,true)), fn($q)=>$q->whereNull('archived_at'))
            ->orderBy('sort_order')->orderBy('id')->get();
    }

    private static function advance($room,int $now,?int $uid,array $input): void
    {
        $questions = self::questions($room);
        $members = DB::table('cup_entries')->where('room_id',$room->id);
        while ($now >= $room->opened_ms) {
            $q = $questions[$room->position];
            $limit = $q->time_seconds * 1000;
            $elapsed = $now - $room->opened_ms;
            $answers = DB::table('cup_answers')->where(['room_id'=>$room->id,'question_id'=>$q->id]);
            $answered = $answers->pluck('user_id');
            if ($uid && ($input['action'] ?? '') === 'answer' && (int)$input['question_id'] === $q->id
                && $elapsed < $limit && ! $answered->contains($uid)) {
                $value = trim($input['value']);
                if ($q->question_type === 'choice') {
                    $option = DB::table('competition_options')->where('question_id',$q->id)->get()
                        ->first(fn($option)=>(string)$option->id === $value);
                    abort_unless($option,422);
                    $correct = $option->is_correct;
                } else {
                    $correct = DB::table('competition_text_answers')->where('question_id',$q->id)->get()
                        ->contains(fn($a)=>$a->match_mode === 'exact' ? $a->correct_answer === $value :
                            str($a->correct_answer)->squish()->lower()->toString() === str($value)->squish()->lower()->toString());
                }
                $points = $correct ? $q->points : 0;
                DB::table('cup_answers')->insert(['room_id'=>$room->id,'user_id'=>$uid,'question_id'=>$q->id,
                    'value'=>$value,'spent_ms'=>$elapsed,'points'=>$points]);
                (clone $members)->where('user_id',$uid)->incrementEach(['score'=>$points,'spent_ms'=>$elapsed]);
                $answered->push($uid);
                LiveUpdates::arena($room->competition_id, (clone $members)->where('user_id', '<>', $uid)->pluck('user_id')->all());
            }
            $complete = $answered->count() === $members->count();
            if (! $complete && $elapsed < $limit) {
                return;
            }
            if (! $complete) {
                (clone $members)->whereNotIn('user_id',$answered)->increment('spent_ms',$limit);
            }
            if (++$room->position === $questions->count()) {
                DB::table('cup_rooms')->where('id',$room->id)->update(['closed'=>true]);
                $top = $members->max('score');
                $active = DB::table('cup_answers')->where('room_id',$room->id)->distinct()->pluck('user_id');
                $leader = (clone $members)->whereIn('user_id',$active)->orderByDesc('score')
                    ->orderBy('spent_ms')->orderBy('user_id')->value('user_id');
                $winner = $room->stage===3 ? $leader : null;
                if ($winner) {
                    $race = DB::table('competitions')->find($room->competition_id);
                    RewardCredit::give($winner,$race->cup_beans,$race->cup_sch,'cup',$race->id,'Đấu trường Tri thức · S'.$race->season);
                }
                foreach ($members->get() as $player) {
                    $passed = $active->contains($player->user_id) && $player->score === $top;
                    $state = ! $passed ? 'lost' : ($room->stage===3 ? ($player->user_id===$winner ? 'winner' : 'lost') : 'passed');
                    (clone $members)->where('user_id',$player->user_id)->update(['status'=>$state,'top_one'=>$player->user_id===$leader]);

                }
                return;
            }
            $room->opened_ms += min($limit,$elapsed)+self::COUNTDOWN_MS;
            DB::table('cup_rooms')->where('id',$room->id)->update(['position'=>$room->position,'opened_ms'=>$room->opened_ms]);
        }
    }

    private static function close($race,int $end): void
    {
        $id = $race->id;
        foreach (DB::table('cup_rooms')->where(['competition_id'=>$id,'closed'=>false])->get() as $room) {
            self::advance($room,$end,null,[]);
        }
        DB::table('cup_rooms')->where('competition_id',$id)->update(['closed'=>true]);
        self::entries($id)->whereIn('status',['waiting','playing'])->update(['status'=>'expired']);
        DB::table('competitions')->where('id',$id)->update(['prizes_paid_at'=>now(),'status'=>'finished']);
    }
}
