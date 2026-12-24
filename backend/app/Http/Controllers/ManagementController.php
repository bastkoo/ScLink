<?php

namespace App\Http\Controllers;

use App\Models\Post;
use App\Models\Role;
use App\Models\User;
use App\Services\Access;
use App\Services\Confessions;
use App\Services\Daily;
use App\Services\FeedImages;
use App\Services\SocialActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ManagementController extends Controller
{
    public function community(Request $request)
    {
        $user = $request->user();
        $latest = Post::where('post_type', 'confession')->where('status', 'published')
            ->latest('created_at')->latest('id')->withCount('comments')->with('images')->first();
        $day = Daily::today()->toDateString();
        $progress = $user ? DB::table('user_missions')->where('user_id', $user->id)
            ->where('period_start', $day)->get()->keyBy('mission_id') : collect();
        $tasks = Daily::active()->orderBy('id')->get()->map(function ($task) use ($progress) {
            $entry = $progress->get($task->id);

            return ['title' => $task->title, 'action' => $task->action_type, 'target' => $entry?->target ?? $task->target_count, 'progress' => $entry?->progress ?? 0];
        });

        $history = $request->boolean('history');
        $contests = DB::table('competitions')
            ->whereIn('status', $history ? ['open', 'ongoing', 'finished'] : ['open', 'ongoing'])
            ->when(! $history, fn ($q) => $q->where('end_at', '>', now()));
        $contests = $contests
            ->orderBy('start_at')->select('id', 'title', 'format', 'season', 'trophy', 'room_size_1', 'room_size_2', 'room_size_3', 'cup_minutes', 'cup_sch', 'cup_beans', 'cup_rules', 'status', 'description', 'start_at', 'end_at', 'max_participants', 'prizes')
            ->selectRaw("(SELECT COUNT(*) FROM competition_registrations r WHERE r.competition_id=competitions.id AND r.status <> 'cancelled') AS occupied")
            ->selectRaw("EXISTS(SELECT 1 FROM competition_registrations r WHERE r.competition_id=competitions.id AND r.user_id=? AND r.status <> 'cancelled') AS registered", [$user?->id])
            ->selectRaw('(SELECT s.status FROM competition_submissions s WHERE s.competition_id=competitions.id AND s.user_id=? ORDER BY s.id DESC LIMIT 1) AS attempt', [$user?->id])
            ->selectRaw('(SELECT COUNT(*) FROM competition_questions q WHERE q.competition_id=competitions.id AND q.archived_at IS NULL) AS questions')->get();
        $medals = $contests->isEmpty() ? collect() : DB::table('competition_medals as m')->join('badges as b', 'm.badge_id', '=', 'b.id')
            ->whereIn('m.competition_id', $contests->pluck('id'))
            ->get(['m.competition_id', 'm.medal', 'b.image_url'])->groupBy('competition_id');

        return response()->json([
            'announcements' => $this->visibleAnnouncements()->latest('id')->limit(5)->get(['id', 'title', 'content'])->map(fn ($a) => [
                'id' => $a->id, 'title' => $a->title, 'content' => Str::limit(Str::squish($a->content), 150, '…'),
            ]),
            'latest' => $latest ? ['id' => $latest->id, 'comments' => $latest->comments_count, 'content' => $latest->content, 'images' => $latest->images->sortBy('sort_order')->pluck('image_url')->values()] : null,
            'contests' => $contests->each(function ($contest) use ($medals) {
                    $contest->prizes = json_decode($contest->prizes);
                    $contest->medals = $medals->get($contest->id, collect())->pluck('image_url', 'medal');
                }),
            'effect' => DB::table('seasonal_effect')->value('effect'),
            'serverTime' => now()->getTimestampMs(),
            'day' => $day, 'tasks' => $tasks, 'streak' => Daily::streak($user?->streak()->first()), 'signedIn' => (bool) $user,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function effect(Request $request)
    {
        Access::check('appearance.manage');
        $data = $request->validate(['effect' => 'required|string|in:off,sakura,apricot,autumn,snow']);
        DB::table('seasonal_effect')->where('id', 1)->update($data);

        return $data;
    }

    private function visibleAnnouncements()
    {
        return DB::table('announcements')->where(fn ($q) => $q->whereNull('display_until')
            ->orWhere('display_until', '>=', now('Asia/Ho_Chi_Minh')->toDateString()));
    }

    public function activeAnnouncements()
    {
        return response()->json($this->visibleAnnouncements()->whereNotNull('display_until')
            ->latest('id')->get(['id', 'title', 'display_until']))->header('Cache-Control', 'no-store');
    }

    public function announcementDetail(int $id)
    {
        $item = DB::table('announcements')->select('id', 'title', 'content', 'created_at')->find($id);
        abort_unless($item, 404);
        $recent = $this->visibleAnnouncements()->where('id', '<>', $id)->latest('id')->limit(6)->get(['id', 'title']);

        return response()->json(compact('item', 'recent'));
    }

    public function registerContest(Request $request, int $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $contest = DB::table('competitions')->lockForUpdate()->find($id);
            abort_unless($contest && $contest->format === 'quiz' && $contest->status === 'open', 404);
            if (Carbon::parse($contest->start_at, 'UTC')->lte(now())) {
                throw ValidationException::withMessages(['competition' => 'Cuộc thi đã bắt đầu, đăng ký đã đóng.']);
            }
            $key = ['competition_id' => $id, 'user_id' => $request->user()->id];
            $existing = DB::table('competition_registrations')->where($key)->first();
            if ($existing && $existing->status !== 'cancelled') {
                return ['registered' => true];
            }
            $taken = DB::table('competition_registrations')->where('competition_id', $id)->where('status', '<>', 'cancelled')->count();
            if ($taken >= $contest->max_participants) {
                throw ValidationException::withMessages(['competition' => 'Cuộc thi đã đủ số người đăng ký.']);
            }
            DB::table('competition_registrations')->updateOrInsert($key, ['status' => 'registered', 'registered_at' => now()]);

            return ['registered' => true];
        });
    }

    public function checkin(Request $request)
    {
        abort_unless(Daily::active()->where('action_type', 'daily_checkin')->exists(), 404);
        Daily::record($request->user()->id, 'daily_checkin');

        return response()->json(['ok' => true]);
    }

    public function dashboard(Request $request)
    {
        $rights = Access::rights($request->user());
        abort_unless($rights, 403);
        $request->validate(['q' => 'nullable|string|max:100', 'page' => 'integer|min:1|max:100000', 'status' => 'nullable|in:active,locked,banned', 'role' => 'nullable|integer|min:1']);
        $data = ['rights' => $rights, 'self' => $request->user()->id, 'root' => Access::roles($request->user()->id)->contains('super_admin')];
        $data['contest_admin'] = Access::roles($request->user()->id)->intersect(['admin','super_admin'])->isNotEmpty();
        if (in_array('appearance.manage', $rights)) {
            $data['effect'] = DB::table('seasonal_effect')->value('effect');
        }
        if (in_array('users.lock', $rights)) {
            $accounts = User::select('id', 'username', 'status', 'email')->with(['userRoles:id,user_id,role_id', 'profile:id,user_id,full_name,avatar']);
            $data['totals'] = DB::table('users')->selectRaw('status,count(*) as total')->groupBy('status')->pluck('total', 'status');
            if ($request->filled('status')) {
                $accounts->where('status', $request->input('status'));
            }
            if ($request->filled('role')) {
                $accounts->whereHas('userRoles', fn ($q) => $q->where('role_id', $request->integer('role')));
            }
            if ($request->filled('q')) {
                $term = '%'.addcslashes($request->input('q'), '\\%_').'%';
                $accounts->where(fn ($q) => $q->where('username', 'ilike', $term)->orWhere('email', 'ilike', $term)->orWhereHas('profile', fn ($p) => $p->where('full_name', 'ilike', $term)));
            }
            $data['accounts'] = $accounts->orderBy('id')->paginate(15);
            $data['roles'] = Role::with('permissions:id,name')->orderBy('id')->get();
        }
        if (in_array('roles.manage', $rights)) {
            $data['permissions'] = DB::table('permissions')->whereIn('name', ['clubs.manage', 'clubs.settings', 'clubs.gift', 'posts.moderate', 'users.lock', 'announcements.publish', 'missions.manage', 'competition.create', 'competition.manage'])->orderBy('id')->get();
        }
        if (in_array('confessions.publish', $rights)) {
            $data['reviews'] = Post::whereIn('id', DB::table('confession_reviews')->whereNull('approved')->select('post_id'))
                ->where('status', 'hidden')->with('images')->oldest('id')->get()->map(fn ($p) => [
                    'id' => $p->id, 'content' => $p->content, 'images' => $p->images->sortBy('sort_order')->pluck('image_url')->values(),
                ]);
        }
        if (in_array('pets.manage', $rights)) {
            $data['pets'] = DB::table('pets')->orderBy('id')->get();
        }
        if (in_array('missions.manage', $rights)) {
            $data['missions'] = DB::table('missions')->where('mission_type', 'daily')->latest('id')->get();
        }
        if (in_array('competition.create', $rights) || in_array('competition.manage', $rights)) {
            $data['competitions'] = DB::table('competitions')->when(! in_array('competition.manage', $rights), fn ($q) => $q->where('creator_id', $request->user()->id))
                ->latest('id')->select('id', 'title', 'format', 'season', 'trophy', 'room_size_1', 'room_size_2', 'room_size_3', 'cup_minutes', 'cup_sch', 'cup_beans', 'cup_rules', 'status', 'start_at', 'end_at')
                ->selectRaw('(SELECT count(*) FROM competition_questions q WHERE q.competition_id=competitions.id AND q.archived_at IS NULL) AS question_count')->get();
        }

        return response()->json($data)->header('Cache-Control', 'private, no-store');
    }

    public function account(Request $request, int $id)
    {
        Access::check('users.lock');
        $actor = $request->user()->id;
        abort_if($actor === $id, 403);
        $data = $request->validate(['status' => 'required|in:active,locked,banned', 'roles' => 'sometimes|array', 'roles.*' => 'integer|distinct|exists:roles,id']);
        DB::transaction(function () use ($id, $data, $actor) {
            $user = User::lockForUpdate()->findOrFail($id);
            $roles = Access::roles($id);
            $root = Access::roles($actor)->contains('super_admin');
            abort_if(! $root && $roles->intersect(['super_admin', 'admin'])->isNotEmpty(), 403);
            if (isset($data['roles'])) {
                Access::check('roles.manage');
                $new = Role::whereIn('id', $data['roles'])->pluck('name');
                abort_if(! $root && $new->intersect(['super_admin', 'admin'])->isNotEmpty(), 403);
                DB::table('user_roles')->where('user_id', $id)->whereNotIn('role_id', $data['roles'])->delete();
                foreach ($data['roles'] as $role) {
                    DB::table('user_roles')->insertOrIgnore([
                        'user_id' => $id, 'role_id' => $role, 'assigned_at' => now(), 'assigned_by' => $actor,
                    ]);
                }
            }
            $user->status = $data['status'];
            $user->save();
        });

        return ['ok' => true];
    }

    public function role(Request $request)
    {
        Access::check('roles.manage');
        $data = $request->validate(['name' => 'required|string|max:50|alpha_dash:ascii', 'permissions' => 'present|array', 'permissions.*' => 'integer|distinct|exists:permissions,id']);
        abort_if(in_array(strtolower($data['name']), ['admin', 'super_admin']), 403);
        $editable = DB::table('permissions')->whereIn('name', ['clubs.manage', 'clubs.settings', 'clubs.gift', 'posts.moderate', 'users.lock', 'announcements.publish', 'missions.manage', 'competition.create', 'competition.manage'])->pluck('id');
        abort_if(array_diff($data['permissions'], $editable->all()), 403);
        DB::transaction(function () use ($data, $editable) {
            $role = Role::firstOrCreate(['name' => $data['name']]);
            $keep = $role->permissions()->whereNotIn('permissions.id', $editable)->pluck('permissions.id');
            $role->permissions()->sync($keep->merge($data['permissions'])->all());
        });

        return ['ok' => true];
    }

    public function announcementList()
    {
        return $this->visibleAnnouncements()->latest('id')->paginate(10, ['id', 'title', 'created_at', 'content'])
            ->through(function ($row) {
                $row->content = Str::limit(Str::squish($row->content), 180, '…');
                return $row;
            });
    }

    public function announcementArchive()
    {
        Access::check('announcements.publish');

        return DB::table('announcements')->latest('id')->paginate(10, ['id', 'title', 'created_at', 'content', 'display_until']);
    }

    public function removeAnnouncement(int $id)
    {
        Access::check('announcements.publish');
        abort_unless(DB::table('announcements')->where('id', $id)->delete(), 404);

        return ['ok' => true];
    }

    public function announcement(Request $request, ?int $id = null)
    {
        Access::check('announcements.publish');
        $record = DB::table('announcements')->where('id', $id);
        $existing = $id ? (clone $record)->firstOrFail() : null;
        $date = ['nullable', 'date_format:Y-m-d'];
        if (!$existing || $existing->display_until !== $request->input('display_until')) {
            $date[] = 'after_or_equal:'.now('Asia/Ho_Chi_Minh')->toDateString();
        }
        $values = $request->validate([
            'title' => 'required|string|max:255',
            'content' => 'required|string|max:5000',
            'display_until' => $date,
        ], ['display_until.after_or_equal' => 'Ngày kết thúc phải từ hôm nay trở đi.']);
        $values['updated_at'] = now();
        if ($existing) {
            abort_unless($record->update($values), 404);
        } else {
            DB::table('announcements')->insert($values + ['author_id' => $request->user()->id, 'created_at' => now()]);
        }

        return ['ok' => true];
    }

    public function review(Request $request, ?int $id = null)
    {
        Access::check('confessions.publish');
        if ($id !== null) {
            $request->merge(['ids' => [$id]]);
        }
        $data = $request->validate(['ids' => 'required|array|min:1|max:50', 'ids.*' => 'integer|distinct|min:1', 'approve' => 'required|boolean']);
        $post = Confessions::review($data['ids'], $request->user()->id, $request->boolean('approve'));

        return response()->json(['ok' => true, 'number' => $post?->confession_number])->header('X-Activity', $post ? SocialActivity::recipients($post) : '');
    }

    public function mission(Request $request)
    {
        Access::check('missions.manage');
        $values = $request->validate(['title' => 'required|string|max:255', 'action_type' => ['required', Rule::in(Daily::TYPES)],
            'target_count' => 'required|integer|min:1|max:1000']);
        if (in_array($values['action_type'], ['daily_checkin', 'login'])) {
            $values['target_count'] = 1;
        }
        DB::table('missions')->insert($values + ['mission_type' => 'daily', 'created_at' => now(), 'updated_at' => now()]);
        Daily::reconcileToday();

        return ['ok' => true];
    }

    public function toggle(Request $request, int $id)
    {
        Access::check('missions.manage');
        $request->validate(['active' => 'required|boolean']);
        abort_unless(DB::table('missions')->where('mission_type', 'daily')->where('id', $id)
            ->update(['is_active' => $request->boolean('active'), 'updated_at' => now()]), 404);
        Daily::reconcileToday();

        return ['ok' => true];
    }

    public function competition(Request $request, FeedImages $cloud)
    {
        Access::check('competition.create');

        return $this->saveContest($request, $cloud, $this->values($request));
    }

    public function updateContest(Request $request, int $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $contest = $this->contest($request, $id, true);
            if ($contest->format === 'cup' && $contest->status !== 'draft' && now('UTC')->gte($contest->start_at)) {
                if (! in_array($contest->status,['open','ongoing']) || now('UTC')->gte($contest->end_at)) {
                    throw ValidationException::withMessages(['cup_minutes'=>'Đấu trường đã kết thúc hoặc bị hủy.']);
                }
                $rules = ['cup_minutes'=>'sometimes|integer|between:1,10080'];
                foreach ([1,2,3] as $stage) {
                    $rules['room_size_'.$stage] = 'sometimes|integer|between:2,'.$contest->max_participants;
                }
                $changes = $request->validate($rules);
                if (! $changes) {
                    throw ValidationException::withMessages(['cup_minutes'=>'Chọn thời lượng hoặc số người mỗi phòng.']);
                }
                if (isset($changes['cup_minutes'])) {
                    $changes['end_at'] = Carbon::parse($contest->start_at,'UTC')->addMinutes((int)$changes['cup_minutes']);
                    if ($changes['end_at']->lte(now('UTC'))) {
                        throw ValidationException::withMessages(['cup_minutes'=>'Giờ kết thúc mới phải sau thời điểm hiện tại.']);
                    }
                }
                DB::table('competitions')->where('id',$id)->update($changes + ['updated_at'=>now()]);
                return ['ok'=>true];
            }
            if ($contest->format === 'cup') {
                $request->mergeIfMissing(array_intersect_key((array)$contest,array_flip(['room_size_1','room_size_2','room_size_3'])));
            }
            $values = $this->values($request, $contest->format);
            if (DB::table('competition_registrations')->where('competition_id', $id)->where('status', '<>', 'cancelled')->count() > $values['max_participants']) {
                throw ValidationException::withMessages(['max_participants' => 'Đã có nhiều người đăng ký hơn giới hạn này.']);
            }
            DB::table('competitions')->where('id', $id)->update($values + $this->schedule($id, $values['start_at']) + ['updated_at' => now()]);

            return ['ok' => true];
        });
    }

    private function values(Request $request, ?string $format = null)
    {
        $data = $request->validate([
            'title' => 'required|string|max:255', 'description' => 'nullable|string|max:5000',
            'max_participants' => 'required|integer|min:1|max:100000',
            'start_at' => 'required|date_format:Y-m-d\TH:i',
            'questions' => 'prohibited',
        ]);
        unset($data['questions']);
        $format ??= $request->validate(['format'=>'sometimes|in:quiz,cup'])['format'] ?? 'quiz';
        $data['format'] = $format;
        $data['max_participants'] = $request->integer('max_participants');
        $data['start_at'] = Carbon::parse($data['start_at'], 'Asia/Ho_Chi_Minh')->utc();

        if ($format === 'cup') {
            $data += $request->validate([
                'cup_minutes'=>'required|integer|between:1,10080', 'season'=>'required|string|max:24',
                'trophy'=>'required|integer|between:1,10', 'cup_rules'=>'nullable|string|max:5000',
                'cup_sch'=>'required|integer|between:0,1000000','cup_beans'=>'required|integer|between:0,1000000',
                'max_participants'=>'required|integer|between:2,100000',
                'room_size_1'=>'sometimes|integer|min:2|lte:max_participants',
                'room_size_2'=>'sometimes|integer|min:2|lte:max_participants',
                'room_size_3'=>'sometimes|integer|min:2|lte:max_participants',
                'prizes'=>'prohibited','gold'=>'prohibited','silver'=>'prohibited','bronze'=>'prohibited',
            ]);
            foreach ([1,2,3] as $stage) {
                $key = 'room_size_'.$stage;
                $data[$key] ??= min(4,$data['max_participants']);
            }
            $data['end_at'] = $data['start_at']->copy()->addMinutes((int) $data['cup_minutes']);
        }
        return $data;
    }

    private function schedule(int $id, $start): array
    {
        $minutes = DB::table('competitions')->where('id', $id)->value('cup_minutes');
        if ($minutes) {
            return ['end_at'=>Carbon::parse($start, 'UTC')->addMinutes($minutes)];
        }
        $seconds = (int) DB::table('competition_questions')->whereNull('archived_at')->where('competition_id', $id)->sum('time_seconds');

        return ['end_at' => $seconds ? Carbon::parse($start, 'UTC')->addSeconds($seconds) : null];
    }

    private const MEDALS = ['gold' => 'Vàng', 'silver' => 'Bạc', 'bronze' => 'Đồng'];

    private function contest(Request $request, int $id, bool $lock = false, bool $publishing = false)
    {
        $rights = Access::rights($request->user());
        $contest = DB::table('competitions')->when($lock, fn ($q) => $q->lockForUpdate())->find($id);
        abort_unless($contest, 404);
        abort_unless(in_array('competition.manage', $rights) || (in_array('competition.create', $rights) && $contest->creator_id === $request->user()->id), 403);
        if ($contest->status !== 'draft') {
            $roles = Access::roles($request->user()->id);
            abort_unless($roles->contains('super_admin') || (! $publishing && $roles->contains('admin')), 403);
        }

        return $contest;
    }

    private function saveContest(Request $request, FeedImages $cloud, array $values, ?int $id = null)
    {
        $rule = 'sometimes|required|file|image|mimes:jpg,jpeg,png,webp|max:2048|dimensions:max_width=6000,max_height=6000';
        $files = $request->validate(array_fill_keys(array_keys(self::MEDALS), $rule));
        if ($id !== null) {
            abort_unless($this->contest($request, $id)->format === 'quiz', 422);
            if (! $files && ! $request->has('prizes')) {
                throw ValidationException::withMessages(['medal' => 'Hãy chọn ít nhất một ảnh huy hiệu.']);
            }
        }
        $request->validate([
            'prizes' => 'sometimes|array|list|size:3',
            'prizes.*' => 'required|array:sch,beans',
            'prizes.*.sch' => 'required|integer|min:0|max:1000000',
            'prizes.*.beans' => 'required|integer|min:0|max:1000000',
        ]);
        $uploads = [];
        try {
            foreach ($files as $name => $file) {
                $uploads[$name] = $cloud->upload($file->getRealPath());
            }
            $saved = DB::transaction(function () use ($request, $values, $id, $uploads) {
                $stamp = ['created_at' => now(), 'updated_at' => now()];
                if ($id === null) {
                    $id = DB::table('competitions')->insertGetId($values + $stamp + ['creator_id' => $request->user()->id, 'status' => 'draft']);
                }
                $contest = $this->contest($request, $id, true);
                if ($request->has('prizes')) {
                    $prizes = array_map(fn ($row) => array_map('intval', $row), $request->input('prizes'));
                    if ($contest->prizes_paid_at || $contest->status === 'finished' || ($contest->status !== 'draft' && now()->gte($contest->end_at))) {
                        if ($prizes != json_decode($contest->prizes, true)) {
                            throw ValidationException::withMessages(['prizes' => 'Cuộc thi đã kết thúc hoặc đã trao thưởng.']);
                        }
                    } else {
                        DB::table('competitions')->where('id', $id)->update(['prizes' => json_encode($prizes)]);
                    }
                }
                foreach ($uploads as $name => $url) {
                    $key = ['competition_id' => $id, 'medal' => $name];
                    $badge = DB::table('competition_medals')->where($key)->value('badge_id');
                    if ($badge) {
                        DB::table('badges')->where('id', $badge)->update(['image_url' => $url, 'updated_at' => now()]);
                    } else {
                        $badge = DB::table('badges')->insertGetId($stamp + ['name' => mb_substr(self::MEDALS[$name].' · '.$contest->title, 0, 100), 'image_url' => $url, 'badge_type' => 'competition']);
                        DB::table('competition_medals')->insert($key + ['badge_id' => $badge]);
                    }
                }

                return $id;
            });
        } catch (\Throwable $e) {
            foreach ($uploads as $url) {
                $cloud->discard($url);
            }
            throw $e;
        }

        return ['id' => $saved];
    }

    public function medals(Request $request, int $id, FeedImages $cloud)
    {
        return $this->saveContest($request, $cloud, [], $id);
    }

    private function protectLiveQuestions(object $contest): bool
    {
        if (! in_array($contest->status, ['open','ongoing','finished']) || now('UTC')->lt($contest->start_at)) {
            return false;
        }
        $questions = DB::table('competition_questions')->where('competition_id',$contest->id)
            ->whereNull('archived_at')->orderBy('sort_order')->orderBy('id');
        if ($contest->format === 'cup') {
            foreach ([1,2,3] as $stage) {
                DB::table('cup_rooms')->where(['competition_id'=>$contest->id,'stage'=>$stage,'closed'=>false])
                    ->whereNull('question_ids')->update(['question_ids'=>json_encode((clone $questions)->where('stage',$stage)->pluck('id'))]);
            }
        } elseif (! $contest->live_question_ids) {
            DB::table('competitions')->where('id',$contest->id)->update(['live_question_ids'=>json_encode($questions->pluck('id'))]);
        }

        return true;
    }

    public function deleteQuestion(Request $request, int $id, int $question)
    {
        return DB::transaction(function () use ($request,$id,$question) {
            $contest = $this->contest($request,$id,true);
            $active = DB::table('competition_questions')->where('competition_id',$id)->whereNull('archived_at');
            $target = (clone $active)->find($question);
            abort_unless($target,404);
            $stage = (clone $active)->where('stage',$target->stage);
            if (in_array($contest->status,['open','ongoing']) && now('UTC')->lt($contest->end_at) && $stage->count() === 1) {
                throw ValidationException::withMessages(['questions'=>'Hãy thêm câu thay thế trước khi xóa câu cuối của đề hoặc vòng đang mở.']);
            }
            $protected = $this->protectLiveQuestions($contest);
            (clone $active)->where('id',$question)->update(['archived_at'=>now(),'updated_at'=>now()]);
            if (! $protected) {
                $stage->where('sort_order','>',$target->sort_order)->decrement('sort_order');
                DB::table('competitions')->where('id',$id)->update($this->schedule($id,$contest->start_at));
            }

            return ['ok'=>true];
        });
    }

    public function questions(Request $request, int $id)
    {
        $this->contest($request, $id);
        $data = $request->validate([
            'edit' => 'nullable|integer|min:1',
            'stage' => 'sometimes|integer|between:1,3',
            'questions.*.stage' => 'sometimes|integer|between:1,3',
            'questions.*.seconds' => 'sometimes|integer|min:1|max:86400',
            'questions' => 'required|array|min:1|max:100', 'questions.*.text' => 'required|string|max:5000',
            'questions.*.type' => 'required|in:choice,text', 'questions.*.points' => 'required|integer|min:1|max:1000',
            'questions.*.options' => 'nullable|array|max:6', 'questions.*.options.*' => 'nullable|string|max:1000',
            'questions.*.answer' => 'required|string|max:1000',
        ]);
        $items = $data['questions'];
        DB::transaction(function () use ($request, $id, $items, $data) {
            $contest = $this->contest($request, $id, true);
            $protected = $this->protectLiveQuestions($contest);
            $existing = DB::table('competition_questions')->whereNull('archived_at')->where('competition_id', $id)->count();
            $edit = $data['edit'] ?? null;
            if ($edit) {
                abort_unless(count($items) === 1 && DB::table('competition_questions')->whereNull('archived_at')->where('competition_id', $id)->where('id', $edit)->exists(), 404);
            }
            if (! $edit && $existing + count($items) > 100) {
                throw ValidationException::withMessages(['questions' => 'Mỗi cuộc thi có tối đa 100 câu hỏi.']);
            }
            $stamp = ['created_at' => now(), 'updated_at' => now()];
            $counts = DB::table('competition_questions')->whereNull('archived_at')->where('competition_id',$id)
                ->selectRaw('stage, max(sort_order) as last_position')->groupBy('stage')->pluck('last_position','stage')->all();
            foreach (array_values($items) as $index => $question) {
                if (isset($data['stage'])) {
                    $question['stage'] = $data['stage'];
                }
                if ($contest->format === 'cup' && $edit && ! DB::table('competition_questions')
                    ->where('id',$edit)->where('stage',$question['stage'] ?? null)->exists()) {
                    throw ValidationException::withMessages(['stage'=>'Không thể chuyển câu đã lưu sang vòng khác.']);
                }
                if ($contest->format === 'cup' && (! isset($question['stage']) ||
                    ($question['type'] === 'choice' && count($question['options'] ?? []) !== 4))) {
                    throw ValidationException::withMessages(['questions'=>'Chọn vòng thi và nhập đủ bốn lựa chọn cho câu trắc nghiệm.']);
                }
                $fields = ['stage'=>$question['stage'] ?? 1, 'question_text' => $question['text'], 'points' => $question['points'], 'time_seconds' => $question['seconds'] ?? 30, 'question_type' => $question['type'], 'updated_at' => now()];
                $previous = collect();
                if ($edit && $protected) {
                    $old = DB::table('competition_questions')->where('id',$edit);
                    $position = $old->value('sort_order');
                    $old->update(['archived_at'=>now()]);
                    $qid = DB::table('competition_questions')->insertGetId($fields + $stamp + ['competition_id'=>$id,'sort_order'=>$position]);
                } elseif ($edit) {
                    $qid = $edit;
                    DB::table('competition_questions')->whereNull('archived_at')->where('id', $qid)->update($fields);
                    DB::table('competition_text_answers')->where('question_id', $qid)->delete();
                    $previous = DB::table('competition_options')->where('question_id', $qid)->orderBy('option_label')->pluck('id');
                } else {
                    $stage = $fields['stage'];
                    $counts[$stage] = ($counts[$stage] ?? 0) + 1;
                    $position = $contest->format === 'cup' || $protected ? $counts[$stage] : $existing + $index;
                    $qid = DB::table('competition_questions')->insertGetId($fields + $stamp + ['competition_id' => $id, 'sort_order' => $position]);
                }
                $used = 0;
                if ($question['type'] === 'text') {
                    DB::table('competition_text_answers')->insert($stamp + ['question_id' => $qid, 'correct_answer' => $question['answer'], 'match_mode' => 'normalized']);
                } else {
                    $options = array_values($question['options'] ?? []);
                    if (count($options) < 2 || in_array(null, $options, true) || count(array_unique($options)) !== count($options) || ! in_array($question['answer'], $options, true)) {
                        throw ValidationException::withMessages(['options' => 'Cần ít nhất hai lựa chọn khác nhau và một đáp án đúng.']);
                    }
                    foreach ($options as $i => $text) {
                        $fields = ['option_label' => chr(65 + $i), 'option_text' => $text, 'is_correct' => $question['answer'] === $text, 'updated_at' => now()];
                        if (isset($previous[$i])) {
                            DB::table('competition_options')->where('id', $previous[$i])->update($fields);
                        } else {
                            DB::table('competition_options')->insert($stamp + $fields + ['question_id' => $qid]);
                        }
                        $used++;
                    }
                }
                $remove = $previous->slice($used);
                if (DB::table('competition_answers')->whereIn('selected_option_id', $remove)->exists()) {
                    throw ValidationException::withMessages(['options' => 'Không thể xóa lựa chọn đã có người trả lời.']);
                }
                DB::table('competition_options')->whereIn('id', $remove)->delete();
            }
            if (! $protected) {
                DB::table('competitions')->where('id', $id)->update($this->schedule($id, $contest->start_at));
            }

            return $id;
        });

        return ['id' => $id];
    }

    public function details(Request $request, int $id)
    {
        $contest = $this->contest($request, $id);
        $medals = DB::table('competition_medals as m')->join('badges as b', 'm.badge_id', '=', 'b.id')->where('competition_id', $id)->pluck('image_url', 'medal');
        $questions = DB::table('competition_questions')->whereNull('archived_at')->where('competition_id', $id)->orderBy('stage')->orderBy('sort_order')->get();
        $ids = $questions->pluck('id')->filter(fn ($qid) => $qid === $request->integer('edit'));
        $choices = DB::table('competition_options')->whereIn('question_id', $ids)->orderBy('option_label')->get()->groupBy('question_id');
        $answers = DB::table('competition_text_answers')->whereIn('question_id', $ids)->get()->groupBy('question_id');
        foreach ($questions as $question) {
            $question->options = $choices->get($question->id, []);
            $question->answers = $answers->get($question->id, []);
        }

        $contest->cup_started = $contest->format==='cup' && $contest->status!=='draft' && now('UTC')->gte($contest->start_at);
        $contest->prizes = json_decode($contest->prizes);
        $contest->prizes_locked = $contest->prizes_paid_at || $contest->status === 'finished' || ($contest->status !== 'draft' && now()->gte($contest->end_at));
        return response()->json(compact('contest', 'questions', 'medals'))->header('Cache-Control', 'private, no-store');
    }

    public function publish(Request $request, int $id)
    {
        Access::check('competition.manage');
        $request->validate(['status' => 'required|in:open,cancelled']);
        return DB::transaction(function () use ($request, $id) {
            $contest = $this->contest($request, $id, true, true);
            $changes = ['status' => $request->status, 'updated_at' => now()];
            if ($request->status === 'open') {
                abort_unless($contest->status === 'draft', 409);
                if ($contest->format === 'cup') {
                    $stages = DB::table('competition_questions')->whereNull('archived_at')->where('competition_id', $id)->distinct()->pluck('stage')->all();
                    $missing = array_diff([1, 2, 3], $stages);
                    if ($missing) {
                        throw ValidationException::withMessages(['questions' => 'Chưa có câu hỏi ở vòng '.implode(', ', $missing).'. Hãy thêm và lưu câu hỏi trước khi mở.']);
                    }
                }
                $changes += $this->schedule($id, $contest->start_at);
                if (! $changes['end_at']) {
                    throw ValidationException::withMessages(['questions' => 'Hãy lưu ít nhất một câu hỏi trước khi mở cuộc thi.']);
                }
                if (now('UTC')->gte($changes['end_at'])) {
                    throw ValidationException::withMessages(['start_at' => 'Đã hết thời gian thi. Vui lòng cập nhật giờ bắt đầu trong phần Thông tin và lịch thi.']);
                }
            } else {
                abort_unless(in_array($contest->status, ['draft', 'open', 'ongoing']), 409);
            }
            DB::table('competitions')->where('id', $id)->update($changes);

            return ['ok' => true];
        });
    }
}
