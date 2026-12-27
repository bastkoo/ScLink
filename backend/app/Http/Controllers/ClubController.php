<?php

namespace App\Http\Controllers;

use App\Services\ReadCache;

use App\Services\Access;
use App\Services\FeedImages;
use App\Services\PetCare;
use App\Services\SocialActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class ClubController extends Controller
{
    private function check(bool $ok, string $message): void
    {
        if (! $ok) {
            throw ValidationException::withMessages(['club' => $message]);
        }
    }

    private function members(int $id)
    {
        return DB::table('club_members')->where('club_id', $id);
    }

    private function summary()
    {
        return DB::table('clubs as c')->select('c.*')
            ->selectRaw('(SELECT count(*) FROM club_members WHERE club_id=c.id) AS members')
            ->selectRaw('(SELECT coalesce(sum(amount),0)::bigint FROM club_points WHERE club_id=c.id AND created_at >= ? AND created_at < ?) AS score', [\App\Services\ClubAwards::year().'-01-01', (\App\Services\ClubAwards::year()+1).'-01-01']);
    }

    public function show(Request $request, ?int $id = null)
    {
        \App\Services\ClubAwards::settle();
        $uid = $request->user()?->id;
        $mine = $uid ? DB::table('club_members')->where('user_id', $uid)->first() : null;
        $rights = Access::rights($request->user());
        $config = ReadCache::get('clubs', 'club-settings', 3600, fn () => DB::table('club_settings')->first());
        $out = [
            'year' => \App\Services\ClubAwards::year(), 'beans' => json_decode($config->beans), 'rewards_sch' => json_decode($config->rewards_sch),
            'me' => $uid, 'mine' => $mine?->club_id, 'threshold' => $config->threshold,
            'sch' => $uid ? PetCare::sch($uid) : 0, 'settings' => in_array('clubs.settings', $rights),
            'gift' => in_array('clubs.gift', $rights), 'manage' => in_array('clubs.manage', $rights),
        ];
        if (! $id) {
            $request->validate(['q' => 'nullable|string|max:60', 'page' => 'integer|min:1|max:100000']);
            $out['top'] = ReadCache::get('clubs', 'club-top:'.$out['year'], 60, fn () => $this->summary()->orderByDesc('score')->orderBy('c.id')->limit(20)->get());
            $out['directory'] = $this->summary()->when($request->filled('q'), fn ($q) => $q->where('c.name', 'ilike', '%'.$request->input('q').'%'))
                ->orderByDesc('c.id')->paginate(12);
        } else {
            $out['club'] = $this->summary()->where('c.id', $id)->firstOrFail();
            $out['members'] = DB::table('club_members as m')->join('users as u', 'u.id', '=', 'm.user_id')
                ->leftJoin('user_profiles as p', 'p.user_id', '=', 'u.id')->where('m.club_id', $id)->orderBy('m.seat')
                ->get(['m.seat', 'm.deputy', 'u.id', 'u.username', 'p.avatar', 'p.full_name']);
            $out['pending'] = $uid ? DB::table('club_pending')->where(['club_id' => $id, 'user_id' => $uid])->value('kind') : null;
            $out['posts'] = DB::table('club_posts as p')->join('users as u', 'u.id', '=', 'p.user_id')
                ->where('p.club_id', $id)->whereNull('p.deleted_at')->orderByDesc('p.id')->paginate(10, ['p.*', 'u.username']);
            $images = DB::table('club_post_images')->whereIn('post_id', $out['posts']->getCollection()->pluck('id'))
                ->orderBy('id')->get()->groupBy('post_id');
            $comments = DB::table('club_comments as c')->join('users as u', 'u.id', '=', 'c.user_id')
                ->leftJoin('user_profiles as p', 'p.user_id', '=', 'c.user_id')
                ->whereIn('c.post_id', $out['posts']->getCollection()->pluck('id'))
                ->orderBy('c.id')->get(['c.*', 'u.username', 'p.full_name'])->groupBy('post_id');
            $out['posts']->through(function ($post) use ($images, $comments) {
                $post->comments = $comments->get($post->id, collect())->all();
                $post->images = $images->get($post->id, collect())->pluck('image_url')->all();

                return $post;
            });
            if ($mine && $mine->club_id === $id && ($mine->seat === 1 || $mine->deputy)) {
                $out['queue'] = DB::table('club_pending as i')->join('users as u', 'u.id', '=', 'i.user_id')
                    ->where('i.club_id', $id)->orderBy('i.id')->get(['i.kind', 'i.user_id', 'u.username']);
            }
        }

        return response()->json($out)->header('Cache-Control', 'private, no-store');
    }

    public function settings(Request $request)
    {
        Access::check('clubs.settings');
        \App\Services\ClubAwards::settle();
        $request->validate([
            'threshold' => 'required_without_all:beans,rewards_sch|integer|min:0|max:1000000000',
            'beans' => 'sometimes|array|list|size:5',
            'beans.*' => 'required|integer|min:0|max:1000000',
            'rewards_sch' => 'sometimes|array|list|size:5',
            'rewards_sch.*' => 'required|integer|min:0|max:1000000',
        ]);
        $values = $request->only('threshold');
        foreach (['beans', 'rewards_sch'] as $key) {
            if ($request->has($key)) {
                $values[$key] = json_encode(array_map('intval', $request->input($key)));
            }
        }
        DB::table('club_settings')->where('id', 1)->update($values);

        return response()->json(['ok' => true]);
    }

    private function eligible(int $uid): void
    {
        $this->check(! DB::table('club_members')->where('user_id', $uid)->exists(), 'Tài khoản đã tham gia một CLB.');
        $this->check(PetCare::sch($uid) >= DB::table('club_settings')->value('threshold'), 'Bạn chưa đủ Sch để tạo CLB.');
    }

    private function invite(int $id, int $actor, string $names): array
    {
        $names = array_unique(preg_split('/[\s,@]+/u', $names, -1, PREG_SPLIT_NO_EMPTY));
        if (! $names) {
            return [];
        }
        $this->check(count($names) <= 14, 'Mỗi lần chỉ mời tối đa 14 người.');
        $targets = DB::table('users')->whereIn('username', $names)->where('status', 'active')->orderBy('id')->get();
        $this->check($targets->count() === count($names), 'Có tên đăng nhập không tồn tại hoặc tài khoản đã bị khóa.');
        foreach ($targets as $user) {
            $this->check(! DB::table('club_members')->where('user_id', $user->id)->exists(), $user->username.' đã thuộc một CLB.');
            $inserted = DB::table('club_pending')->insertOrIgnore(['club_id' => $id, 'sender_id' => $actor, 'user_id' => $user->id, 'kind' => 'invite']);
            $this->check((bool) $inserted, $user->username.' đã có lời mời hoặc yêu cầu chờ duyệt.');
        }

        return $targets->pluck('id')->all();
    }

    public function create(Request $request, FeedImages $images)
    {
        $uid = $request->user()->id;
        $request->validate(['name' => 'required|string|max:60', 'description' => 'nullable|string|max:500',
            'logo' => 'required|image|mimes:jpg,jpeg,png,webp|max:2048', 'approval' => 'required|boolean', 'invites' => 'nullable|string|max:800']);
        $this->eligible($uid);
        $logo = $images->upload($request->file('logo')->getRealPath());
        try {
            [$id,$targets] = DB::transaction(function () use ($request, $uid, $logo) {
                DB::table('users')->where('id', $uid)->lockForUpdate()->firstOrFail();
                DB::table('user_points')->where('user_id', $uid)->lockForUpdate()->first();
                $this->eligible($uid);
                $club = DB::selectOne('INSERT INTO clubs(name,description,logo,approval) VALUES(?,?,?,?) ON CONFLICT DO NOTHING RETURNING id',
                    [trim($request->name), (string) $request->description, $logo, $request->boolean('approval')]);
                $this->check((bool) $club, 'Tên CLB đã được sử dụng.');
                $this->admit($club->id, $uid);

                return [$club->id, $this->invite($club->id, $uid, (string) $request->invites)];
            });
        } catch (Throwable $e) {
            $images->discard($logo);
            throw $e;
        }

        return response()->json(['id' => $id], 201)->header('X-Activity', SocialActivity::signal($targets));
    }

    private function admit(int $id, int $uid): void
    {
        DB::table('users')->where('id', $uid)->where('status', 'active')->lockForUpdate()->firstOrFail();
        $slots = array_diff(range(1, 15), $this->members($id)->pluck('seat')->all());
        $this->check((bool) $slots, 'CLB đã đủ 15 thành viên.');
        $this->check((bool) DB::table('club_members')->insertOrIgnore(['club_id' => $id, 'user_id' => $uid, 'seat' => min($slots)]), 'Tài khoản đã thuộc một CLB.');
        DB::table('club_pending')->where('user_id', $uid)->delete();
    }

    private function moderate(Request $request, int $id, FeedImages $cloud)
    {
        Access::check('clubs.manage');
        $files = DB::transaction(function () use ($request, $id) {
            $club = DB::table('clubs')->where('id', $id)->lockForUpdate()->firstOrFail();
            $files = array_filter([$club->logo]);
            if ($request->input('action') === 'remove_logo') {
                abort_unless($club->logo && $club->logo === $request->input('logo'), 409);
                DB::table('clubs')->where('id', $id)->update(['logo' => null]);

                return $files;
            }
            $this->check($request->input('confirm') === $club->name, 'Nhập đúng tên CLB để xác nhận giải tán.');
            $files = array_merge($files, DB::table('club_post_images')->whereIn('post_id', DB::table('club_posts')->where('club_id', $id)->select('id'))->pluck('image_url')->all());
            DB::table('notification_reads')->where('kind', 'club_invite')->whereIn('event', DB::table('club_pending')->where('club_id', $id)->select('id'))->delete();
            foreach (['club_pending', 'club_posts', 'club_points', 'club_members'] as $table) {
                DB::table($table)->where('club_id', $id)->delete();
            }
            DB::table('clubs')->where('id', $id)->delete();

            return $files;
        });
        DB::afterCommit(function () use ($files, $cloud) {
            foreach ($files as $file) {
                $cloud->discard($file);
            }
        });

        return response()->json(['ok' => true]);
    }

    private function story(int $club, int $post): object
    {
        return DB::table('club_posts')->where(['id' => $post, 'club_id' => $club])->whereNull('deleted_at')->firstOrFail();
    }

    private function authorizeStory(?object $member, int $uid, object $post): void
    {
        abort_unless($post->user_id === $uid || $member?->seat === 1 || $member?->deputy, 403);
    }

    private function publish(Request $request, int $id, FeedImages $cloud)
    {
        $uid = $request->user()->id;
        $logo = $request->input('action') === 'logo';
        $rule = 'required|file|image|mimes:jpg,jpeg,png,webp|max:2048|dimensions:max_width=6000,max_height=6000';
        $request->validate($logo ? ['logo' => $rule] : ['images' => 'sometimes|array|max:4', 'images.*' => $rule, 'content' => 'required|string|max:10000']);
        $editing = $request->input('action') === 'edit_post';
        if ($editing) {
            $request->validate(['post_id' => 'required|integer|min:1', 'remove' => 'sometimes|array|max:4', 'remove.*' => 'string']);
        }
        $check = function ($club) use ($uid, $id, $logo, $editing, $request) {
            $member = $this->members($id)->where('user_id', $uid)->first();
            if ($editing) {
                $this->authorizeStory($member, $uid, $this->story($id, $request->integer('post_id')));

                return;
            }
            abort_unless($member && ($member->seat === 1 || $member->deputy), 403);
            if ($logo) {
                $this->check($club->logo === null, 'Chỉ được thay logo sau khi BQL gỡ ảnh cũ.');
            }
        };
        $check(DB::table('clubs')->where('id', $id)->firstOrFail());
        $uploads = $logo ? [$request->file('logo')] : $request->file('images', []);
        $this->check($editing || $logo || $uploads || $request->content !== 'SL1:[]', 'Hãy nhập nội dung hoặc chọn ảnh.');
        $files = [];
        try {
            foreach ($uploads as $upload) {
                $files[] = $cloud->upload($upload->getRealPath());
            }
            $removed = [];
            DB::transaction(function () use ($check, $id, $uid, $files, $logo, $request, $editing, &$removed) {
                $check(DB::table('clubs')->where('id', $id)->lockForUpdate()->firstOrFail());
                if ($logo) {
                    DB::table('clubs')->where('id', $id)->update(['logo' => $files[0]]);

                    return;
                }
                if ($editing) {
                    $post = $request->integer('post_id');
                    $images = DB::table('club_post_images')->where('post_id', $post);
                    $drop = (clone $images)->whereIn('image_url', $request->input('remove', []));
                    $removed = $drop->pluck('image_url')->all();
                    $drop->delete();
                    $count = $images->count() + count($files);
                    $this->check($count <= 4, 'Mỗi bài được đính kèm tối đa 4 ảnh.');
                    $this->check($count || $request->content !== 'SL1:[]', 'Hãy nhập nội dung hoặc chọn ảnh.');
                    DB::table('club_posts')->where('id', $post)->update(['content' => $request->content, 'edited_at' => now()]);
                } else {
                    $post = DB::table('club_posts')->insertGetId(['club_id' => $id, 'user_id' => $uid, 'content' => $request->content]);
                }
                foreach ($files as $file) {
                    DB::table('club_post_images')->insert(['post_id' => $post, 'image_url' => $file]);
                }
            });
        } catch (Throwable $e) {
            foreach ($files as $file) {
                $cloud->discard($file);
            }
            throw $e;
        }
        foreach ($removed as $file) {
            $cloud->discard($file);
        }

        return response()->json(['ok' => true]);
    }

    public function action(Request $request, int $id, FeedImages $cloud)
    {
        $action = $request->input('action');
        if (in_array($action, ['dissolve', 'remove_logo'], true)) {
            return $this->moderate($request, $id, $cloud);
        }
        if (in_array($action, ['delete_post', 'comment'], true)) {
            $request->validate(['post_id' => 'required|integer|min:1', 'content' => 'required_if:action,comment|string|max:2000']);
            DB::transaction(function () use ($request, $id, $action) {
                DB::table('clubs')->where('id', $id)->lockForUpdate()->firstOrFail();
                $uid = $request->user()->id;
                $member = $this->members($id)->where('user_id', $uid)->first();
                $post = $this->story($id, $request->integer('post_id'));
                if ($action === 'delete_post') {
                    $this->authorizeStory($member, $uid, $post);
                    DB::table('club_posts')->where('id', $post->id)->update(['deleted_at' => now()]);
                } else {
                    abort_unless($member, 403);
                    DB::table('club_comments')->insert(['post_id' => $post->id, 'user_id' => $uid, 'content' => $request->input('content')]);
                }
            });

            return response()->json(['ok' => true]);
        }
        if (in_array($action, ['post', 'edit_post', 'logo'], true)) {
            return $this->publish($request, $id, $cloud);
        }
        $request->validate(['action' => 'required|in:join,decline,invite,approve,reject,promote,demote,leave,remove,gift,approval',
            'target' => 'required_if:action,approve,reject,promote,demote,remove|integer|min:1',
            'invites' => 'required_if:action,invite|string|max:800',
            'amount' => 'required_if:action,gift|integer|min:1|max:1000000', 'reason' => 'required_if:action,gift|string|max:200',
            'approval' => 'required_if:action,approval|boolean']);
        $uid = $request->user()->id;
        $targets = DB::transaction(function () use ($request, $id, $uid) {
            $club = DB::table('clubs')->where('id', $id)->lockForUpdate()->firstOrFail();
            $actor = $this->members($id)->where('user_id', $uid)->first();
            $chief = $actor?->seat === 1;
            $board = $chief || $actor?->deputy;
            $target = $request->integer('target');
            $action = $request->input('action');
            $pending = DB::table('club_pending')->where('club_id', $id);
            switch ($action) {
                case 'gift':
                    Access::check('clubs.gift');
                    DB::table('club_points')->insert(['club_id' => $id, 'user_id' => $uid, 'kind' => 'gift', 'amount' => $request->amount, 'reason' => $request->reason]);
                    break;
                case 'join':
                    DB::table('users')->where('id', $uid)->lockForUpdate()->firstOrFail();
                    $this->check(! DB::table('club_members')->where('user_id', $uid)->exists(), 'Bạn đã thuộc một CLB.');
                    $this->check($this->members($id)->count() < 15, 'CLB đã đủ 15 thành viên.');
                    if ($club->approval && ! $pending->where('user_id', $uid)->where('kind', 'invite')->exists()) {
                        DB::table('club_pending')->insertOrIgnore(['club_id' => $id, 'user_id' => $uid, 'sender_id' => $uid, 'kind' => 'request']);
                    } else {
                        $this->admit($id, $uid);
                    }
                    break;
                case 'decline':
                    $pending->where('user_id', $uid)->delete();
                    break;
                case 'invite':
                    abort_unless($board, 403);
                    $this->check($this->members($id)->count() < 15, 'CLB đã đủ thành viên.');

                    return $this->invite($id, $uid, $request->invites);
                case 'approve':
                case 'reject':
                    abort_unless($board, 403);
                    $pending->where('user_id', $target);
                    if ($action === 'approve') {
                        abort_unless($pending->where('kind', 'request')->lockForUpdate()->exists(), 409);
                        $this->admit($id, $target);
                    } else {
                        $pending->delete();
                    }
                    break;
                case 'approval':
                    abort_unless($chief, 403);
                    DB::table('clubs')->where('id', $id)->update(['approval' => $request->boolean('approval')]);
                    break;
                case 'leave':
                    abort_unless($actor && ! $chief, 403);
                    $this->members($id)->where('user_id', $uid)->delete();
                    break;
                default:
                    abort_unless($chief, 403);
                    $member = $this->members($id)->where('user_id', $target)->where('seat', '<>', 1);
                    $member->firstOrFail();
                    if ($action === 'remove') {
                        $member->delete();
                    } elseif ($action === 'demote') {
                        $member->update(['deputy' => null]);
                    } else {
                        $slots = array_diff([1, 2], $this->members($id)->pluck('deputy')->all());
                        $this->check((bool) $slots, 'Chỉ được bổ nhiệm hai phó chủ nhiệm.');
                        $member->whereNull('deputy')->update(['deputy' => min($slots)]);
                    }
            }

            return [];
        });

        return response()->json(['ok' => true])->header('X-Activity',SocialActivity::signal($targets));
    }
}
