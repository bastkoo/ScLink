<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;

final class WolfGame
{
    public const ROLES = [
        'wolf'=>['Ma sói','Cùng bầy chọn một người để cắn mỗi đêm. Sói thắng khi số sói sống ít nhất bằng số người còn lại.'],
        'seer'=>['Tiên tri','Mỗi đêm soi một người để biết họ có thuộc phe Sói không.'],
        'guard'=>['Bảo vệ','Chặn một cú cắn mỗi đêm. Có thể tự bảo vệ, không chọn cùng người hai đêm liên tiếp.'],
        'witch'=>['Phù thủy','Sau lượt Sói, chọn cứu nạn nhân hoặc đầu độc một người. Không thể tự cứu. Mỗi bình dùng một lần trong ván, tối đa một bình mỗi đêm.'],
        'hunter'=>['Thợ săn','Khi bị loại, có 15 giây để chọn một người còn sống đi cùng.'],
        'villager'=>['Dân làng','Thảo luận và bỏ phiếu để tìm hết sói. Phe Làng thắng khi không còn sói.'],
        'cupid'=>['Thần tình yêu','Đêm đầu ghép hai người. Nếu một người chết, người kia cũng bị loại. Cặp khác phe thắng riêng khi chỉ còn hai người.'],
        'elder'=>['Già làng','Chịu được một lần bị sói cắn. Thuốc độc và phiếu loại vẫn có hiệu lực.'],
        'fool'=>['Chàng ngốc','Lần đầu bị làng bỏ phiếu loại, lật vai và sống tiếp nhưng mất quyền bỏ phiếu.'],
        'medium'=>['Thầy đồng','Mỗi đêm trò chuyện riêng với người đã khuất khi bạn còn sống.'],
        'mayor'=>['Trưởng làng','Phiếu của bạn có trọng số hai khi xét kết quả.'],
        'oracle'=>['Nhà ngoại cảm','Mỗi đêm chọn một người để biết chính xác vai trò.'],
        'knight'=>['Hiệp sĩ','Nếu bị Sói cắn chết, kéo theo một Sói đã cắn bạn.'],
        'medic'=>['Y sĩ','Mỗi đêm chọn một người khác để ngăn thuốc độc.'],
        'watcher'=>['Người gác đêm','Mỗi đêm biết một người có được ai chọn làm mục tiêu hay không.'],
        'scout'=>['Trinh sát','Mỗi đêm biết mục tiêu có phải người mang năng lực của làng hay không.'],
        'tracker'=>['Người theo dấu','Mỗi đêm chọn một người khác để biết họ có thực hiện hành động trong lượt đêm chính không.'],
    ];
    public const MIN_PLAYERS = 4;
    public const TIMES = ['end'=>30,'reveal'=>10,'pair'=>18,'night'=>30,'witch'=>18,'day'=>60,'vote'=>25,'hunter'=>15];
    public array $s;
    public function __construct(array $state = [])
    {
        $this->s = $state + ['phase'=>'lobby','day'=>0,'until'=>0,'roles'=>[],'dead'=>[],'actions'=>[],
            'logs'=>[],'chat'=>[],'private'=>[],'pair'=>[],'guard'=>null,'bite'=>null,'heal'=>true,'poison'=>true,
            'armor'=>true,'exposed'=>null,'winner'=>null,'serial'=>0];
    }

    public static function check(bool $ok, string $text='Lựa chọn không hợp lệ.'): void
    {
        if (!$ok) throw ValidationException::withMessages(['game'=>$text]);
    }

    public function start(array $ids): void
    {
        $count=count($ids);
        self::check($this->s['phase']==='lobby' && $count>=self::MIN_PLAYERS && $count<=15,
            'Cần từ '.self::MIN_PLAYERS.' đến 15 người.');
        $random=new \Random\Randomizer(new \Random\Engine\Secure());
        $wolves=$count>=12 ? 3 : ($count>=7 ? 2 : 1);
        $pool=array_diff(array_keys(self::ROLES),['wolf']);
        $core=$count===15?['seer','witch','cupid','medium']:[];
        $town=array_merge($core,array_slice($random->shuffleArray(array_diff($pool,$core)),0,$count-$wolves-count($core)));
        $roles=array_merge(array_fill(0,$wolves,'wolf'),array_pad($town,$count-$wolves,'villager'));
        $this->s['roles']=array_combine($ids,$random->shuffleArray($roles));
        $this->phase('reveal');
    }

    private function phase(string $name): void
    {
        $s = &$this->s;
        $s['phase']=$name;
        $s['serial']++;
        $s['actions']=[];
        $s['until']=isset(self::TIMES[$name]) ? now()->getTimestampMs()+self::TIMES[$name]*1000 : 0;
        if ($name==='end') {
            foreach (['logs','private','chat','pair'] as $key) $s[$key]=[];
            unset($s['attackers'],$s['shooter'],$s['next'],$s['medic']);
            $s['bite']=$s['guard']=null;
        }
        if ($name==='night') {
            $s['day']++;
            $s['bite']=null;
        }
    }

    private function alive(): array
    {
        return array_diff(array_keys($this->s['roles']),$this->s['dead']);
    }

    private function options(int $id): array
    {
        $s=$this->s;
        if (!in_array($id,$this->alive(),true)) return [];
        $role=$s['roles'][$id];
        $others=array_values(array_diff($this->alive(),[$id]));
        switch ($s['phase']) {
            case 'pair': return $role==='cupid'?['pair'=>array_values($this->alive())]:[];
            case 'night':
                return match ($role) {
                    'wolf'=>['bite'=>array_values(array_filter($others,fn($v)=>$s['roles'][$v]!=='wolf'))],
                    'guard'=>['guard'=>array_values(array_diff($this->alive(),[$s['guard']]))],
                    'seer','tracker','watcher','oracle','medic','scout'=>[$role=>$others],
                    default=>[],
                };
            case 'witch':
                if ($role!=='witch') return [];
                $out=[];
                if ($s['heal'] && $s['bite'] && $s['bite']!==$id) $out['heal']=[$s['bite']];
                if ($s['poison']) $out['poison']=$others;
                return $out;
            case 'vote': return $s['exposed']===$id?[]:['vote'=>$others];
        }
        return [];
    }

    public function choices(int $id): array
    {
        if ($this->s['phase']==='hunter' && $this->s['shooter']===$id) return ['shoot'=>array_values($this->alive())];
        return $this->options($id);
    }

    public function act(int $id, string $type, int $target, int $second, int $serial): void
    {
        $s=&$this->s;
        self::check($serial===$s['serial'],'Lượt này đã kết thúc.');
        $choices=$this->choices($id);
        self::check(in_array($target,$choices[$type]??[],true));
        if ($type==='pair') self::check($second!==$target && in_array($second,$choices[$type],true));
        $s['actions'][$id]=[$type,$target,$type==='pair'?$second:0];
    }

    private function majority(string $type): ?int
    {
        $votes=[];
        foreach ($this->s['actions'] as $actor=>[$a,$id]) {
            if ($a===$type) $votes[$id]=($votes[$id]??0)+($type==='vote' && $this->s['roles'][$actor]==='mayor'?2:1);
        }
        if (!$votes) return null;
        $top=array_keys($votes,max($votes));
        return count($top)===1?$top[0]:null;
    }

    public function removePlayer(int $id): void
    {
        $s=&$this->s;
        unset($s['seen'][$id],$s['ready'][$id],$s['actions'][$id],$s['private'][$id]);
        $s['removed'][$id]=true;
        if (in_array($s['phase'],['lobby','end'],true)) return;
        foreach ($s['actions'] as $actor=>$action) {
            if ($action[1]===$id || ($action[2]??0)===$id) unset($s['actions'][$actor]);
        }
        if (in_array($id,$s['pair'],true)) $s['pair']=[];
        if ($s['bite']===$id) $s['bite']=null;
        if (!in_array($id,$s['dead'],true)) $s['dead'][]=$id;
        if ($s['phase']==='hunter' && $s['shooter']===$id) {
            $this->resolve([],$s['next']);
            return;
        }
        $this->checkWinner(null);
    }

    private function resolve(array $targets, string $next): void
    {
        $s=&$this->s;
        $shooter=null;
        $lost=[];
        while ($targets) {
            $id=array_shift($targets);
            if (!in_array($id,$this->alive(),true)) continue;
            $s['dead'][]=$id;
            $lost[]=$id;
            if ($s['roles'][$id]==='hunter') $shooter=$id;
            if (in_array($id,$s['pair'],true)) $targets=array_merge($targets,$s['pair']);
        }
        $s['logs'][]=['phase'=>$s['phase'],'day'=>$s['day'],'lost'=>$lost];
        if ($shooter && $this->alive()) {
            $s['shooter']=$shooter;
            $s['next']=$next;
            $this->phase('hunter');
            return;
        }
        $this->checkWinner($next);
    }

    private function checkWinner(?string $next): void
    {
        $s=&$this->s;
        $alive=$this->alive();
        $wolves=count(array_filter($alive,fn($id)=>$s['roles'][$id]==='wolf'));
        $mixed=count($s['pair'])===2 && count(array_intersect($alive,$s['pair']))===2
            && (($s['roles'][$s['pair'][0]]==='wolf')!==($s['roles'][$s['pair'][1]]==='wolf'));
        if (!$alive) $s['winner']='draw';
        elseif ($mixed && count($alive)===2) $s['winner']='pair';
        elseif (!$wolves) $s['winner']='village';
        elseif (!$mixed && 2*$wolves>=count($alive)) $s['winner']='wolf';
        elseif ($next==='night' && $s['day']>=15) $s['winner']='draw';
        if ($s['winner'] || $next) $this->phase($s['winner']?'end':$next);
    }

    public function advance(): void
    {
        $s=&$this->s;
        if (!$s['until'] || $s['until']>now()->getTimestampMs()) return;
        switch ($s['phase']) {
            case 'reveal':
                $this->phase(in_array('cupid',$s['roles'],true)?'pair':'night');
                break;
            case 'pair':
                foreach ($s['actions'] as [, $a,$b]) {
                    $s['pair']=[$a,$b];
                    $s['private'][$a][]=['pair',$b];
                    $s['private'][$b][]=['pair',$a];
                }
                $this->phase('night');
                break;
            case 'night':
                $s['guard']=$this->majority('guard');
                $bite=$this->majority('bite');
                $s['medic']=$this->majority('medic');
                $s['attackers']=array_keys(array_filter($s['actions'],fn($a)=>$a[0]==='bite' && $a[1]===$bite));
                $s['bite']=$bite===$s['guard']?null:$bite;
                foreach ($s['actions'] as $id=>[$type,$target]) {
                    if ($type==='oracle') $s['private'][$id][]=['role:'.$s['roles'][$target],$target,$s['day']];
                    if ($type==='watcher') $s['private'][$id][]=[in_array($target,array_column(array_diff_key($s['actions'],[$id=>1]),1),true)?'visited':'alone',$target,$s['day']];
                    if ($type==='scout') $s['private'][$id][]=[in_array($s['roles'][$target],['wolf','villager'],true)?'plain':'gifted',$target,$s['day']];
                    if ($type==='seer') $s['private'][$id][]=[$s['roles'][$target]==='wolf'?'wolf':'human',$target,$s['day']];
                    if ($type==='tracker') $s['private'][$id][]=[isset($s['actions'][$target])?'active':'idle',$target,$s['day']];
                }
                $witch=array_search('witch',$s['roles'],true);
                if (in_array($witch,$this->alive(),true)) {
                    $this->phase('witch');
                    break;
                }
                $s['actions']=[];
                // Continue directly to dawn if the witch has been eliminated.
            case 'witch':
                $lost=[];
                if ($this->majority('heal') && ($s['roles'][$s['bite']]??null)!=='witch') $s['heal']=false;
                elseif ($s['bite']) {
                    if ($s['roles'][$s['bite']]==='elder' && $s['armor']) $s['armor']=false;
                    else {
                        $lost[]=$s['bite'];
                        if ($s['roles'][$s['bite']]==='knight' && !empty($s['attackers'])) $lost[]=$s['attackers'][array_rand($s['attackers'])];
                    }
                }
                if ($target=$this->majority('poison')) {
                    $s['poison']=false;
                    if (($s['medic']??null)!==$target) $lost[]=$target;
                }
                $this->resolve($lost,'day');
                break;
            case 'day': $this->phase('vote'); break;
            case 'vote':
                $target=$this->majority('vote');
                if ($target && $s['roles'][$target]==='fool' && !$s['exposed']) {
                    $s['exposed']=$target;
                    $target=null;
                }
                $this->resolve($target?[$target]:[],'night');
                break;
            case 'hunter': $this->resolve([$this->majority('shoot')],$s['next']); break;
        }
    }

    private function night(): bool
    {
        return in_array($this->s['phase'],['pair','night','witch'],true)
            || ($this->s['phase']==='hunter' && $this->s['next']==='day');
    }

    private function channel(int $id): ?string
    {
        $s=$this->s;
        if (in_array($s['phase'],['lobby','end'],true)) return 'public';
        if ($this->night()) {
            $medium=array_search('medium',$s['roles'],true);
            if (in_array($medium,$this->alive(),true) && ($id===$medium || in_array($id,$s['dead'],true))) return 'spirits';
        }
        if (!in_array($id,$this->alive(),true)) return null;
        if (in_array($s['phase'],['day','vote'],true)) return 'public';
        return $this->night() && $s['roles'][$id]==='wolf'?'wolves':null;
    }

    public function chat(int $id,string $text): void
    {
        $channel=$this->channel($id);
        self::check((bool)$channel,'Bạn chưa thể trò chuyện ở lượt này.');
        $this->s['chat'][$channel][]=[$id,$text];
        $this->s['chat'][$channel]=array_slice($this->s['chat'][$channel],-60);
    }

    public function view(int $id, array $players): array
    {
        $s=$this->s;
        $mine=$s['roles'][$id]??null;
        $wolves=$mine==='wolf';
        $channel=$this->channel($id);
        $votes=$s['phase']==='vote' ? array_count_values(array_column($s['actions'],1)) : [];
        $visible=[];
        foreach ($players as $p) {
            $role=$s['roles'][$p->id]??null;
            if ($s['phase']==='end') $p->ready=$s['ready'][$p->id]??false;
            $p->votes=$votes[$p->id]??0;
            $p->dead=in_array($p->id,$s['dead'],true);
            if ($s['winner'] || $p->dead || $p->id===$id || ($wolves && $role==='wolf') || $p->id===$s['exposed']) $p->role=$role;
            $visible[]=$p;
        }
        $messages=$s['chat']['public']??[];
        if ($channel) $messages=$s['chat'][$channel]??[];
        $voice=$channel==='wolves' || ($channel==='public' && in_array($s['phase'],['lobby','day','vote'],true));
        return [
            'voice'=>$voice,'me'=>$id,'players'=>$visible,'phase'=>$s['phase'],'day'=>$s['day'],'serial'=>$s['serial'],
            'left'=>max(0,$s['until']-now()->getTimestampMs()),'winner'=>$s['winner'],'logs'=>$s['logs'],
            'hunterNight'=>$s['phase']==='hunter' && $s['next']==='day',
            'choices'=>(object)$this->choices($id),'selected'=>$s['actions'][$id]??null,
            'intel'=>$s['private'][$id]??[],'channel'=>$channel,'messages'=>$messages,
            'deck'=>array_count_values($s['roles']),
            'roles'=>self::ROLES,'victim'=>$mine==='witch' && $s['phase']==='witch' && !in_array($id,$s['dead'],true) && $s['heal'] && $s['bite']!==$id ? $s['bite']:null,
        ];
    }
}
