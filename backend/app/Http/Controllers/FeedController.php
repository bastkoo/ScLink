<?php

namespace App\Http\Controllers;

use App\Services\ReadCache;

use App\Models\Post;
use App\Services\Hashtags;
use App\Services\Daily;
use App\Services\Access;
use App\Models\PostComment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use App\Services\FeedImages;
use Throwable;

class FeedController extends Controller
{
    private function actor(): array
    {
        if ($user = request()->user()) {
            abort_unless($user->status === 'active', 403);

            return ['user_id' => $user->id];
        }

        return ['guest_id' => session()->remember('feed_guest', fn () => (string) Str::uuid())];
    }

    private function withActivity($query)
    {
        $actor = $this->actor();

        return $query->with(['user:id,username','user.roles:id,name','user.club:clubs.id,clubs.name,clubs.logo','user.profile:user_id,full_name,avatar,birthday'])->withCount('likes')
            ->withExists(['likes as liked' => fn ($likes) => $likes->where($actor)]);
    }

    private function present(Post|PostComment $item, ?Post $parent = null): array
    {
        $post = $parent ?? $item;
        $anonymous = $post->is_anonymous || $post->post_type === 'confession';
        $sameAuthor = $post->user_id !== null
            ? $post->user_id === $item->user_id
            : $post->guest_id === $item->guest_id;

        $data = [
            'id' => $item->id,

            'avatar' => $anonymous && $sameAuthor ? null : $item->user?->profile?->avatar,
            'birthdayToday' => !($anonymous && $sameAuthor) && ($item->user?->profile?->celebratesToday() ?? false),
            'club' => $anonymous && $sameAuthor ? null : $item->user?->club?->only(['id','name','logo']),
            'role_label' => $anonymous && $sameAuthor ? null : \App\Services\Access::displayRole($item->user?->roles->pluck('name') ?? []),
            'profile_id' => $anonymous && $sameAuthor ? null : $item->user?->id,
            'author' => $anonymous && $sameAuthor ? ($post->post_type === 'confession' ? 'SchoLink CONFESSTIONS' : 'Ẩn danh') : (trim($item->user?->profile?->full_name ?? '') ?: ($item->user?->username ?? 'Khách')),
            'content' => $item->content,
            'created_at' => $item->created_at,
            'likes' => (int) $item->likes_count,
            'can_like' => request()->user() && request()->user()->id !== $item->user_id
                && (!$item->guest_id || $item->guest_id !== session('feed_guest')),
            'liked' => (bool) $item->liked,
        ];

        return $parent ? $data + [

            'can_manage' => $this->canManage($item),
            'participant' => hash_hmac('sha256', $post->id.':'.($item->user_id ?? $item->guest_id ?? 'unknown'), config('app.key')),
            'parent_id' => $item->parent_id,
            'replies' => (int) $item->replies_count,
        ] : $data + [
            'grade' => $post->grade,
            'subject_code' => $post->subject_code,
            'subject' => $post->subject_name,
            'can_manage' => $this->canManage($post),
            'can_comment' => request()->user()?->status === 'active',
            'preview' => $post->comments->map(fn ($comment) => $this->present($comment, $post)),
            'roots' => $post->roots_count,
            'title' => $post->title,
            'type' => $post->post_type,
            'images' => $post->images->sortBy('sort_order')->pluck('image_url')->values(),
            'comments' => $post->comments_count,
        ];
    }

    private function canManage(Post|PostComment $post): bool
    {
        if ($post instanceof Post && $post->status !== 'published') {
            return false;
        }
        $user = request()->user();
        if (! $user) {
            return $post->user_id === null && $post->guest_id !== null && session('feed_guest') === $post->guest_id;
        }
        if ($user->status !== 'active') {
            return false;
        }
        if ($post->user_id === $user->id) {
            return true;
        }
        $attributes = request()->attributes;
        if (! $attributes->has('moderates_posts')) {
            $attributes->set('moderates_posts', Access::moderatesPosts($user));
        }

        return $attributes->get('moderates_posts');
    }

    private function manageable(int $id): Post
    {
        $post = Post::where('status', 'published')->lockForUpdate()->findOrFail($id);
        abort_unless($this->canManage($post), 403);

        return $post;
    }

    public function destroy(int $post)
    {
        DB::transaction(function () use ($post) {
            $this->manageable($post)->update(['status' => 'deleted']);
        });

        return ['deleted' => true];
    }

    public function update(Request $request, int $post, FeedImages $cloud)
    {
        $current = Post::where('status', 'published')->findOrFail($post);
        abort_unless($this->canManage($current), 403);
        $classification = $current->grade && ! $request->hasAny(['grade', 'subject_code'])
            ? [] : $this->classification($request, $current->post_type);
        $data = $request->validate([
            'content' => 'required|string|max:10000',
            'remove' => 'sometimes|array',
            'remove.*' => 'required|string|distinct',
            'images' => 'sometimes|array|max:4',
            'images.*' => 'required|file|image|mimes:jpg,jpeg,png,webp|max:2048|dimensions:max_width=6000,max_height=6000',
        ]);
        $files = [];
        try {
            foreach ($data['images'] ?? [] as $upload) {
                $files[] = $cloud->upload($upload->getRealPath());
            }
            DB::transaction(function () use ($post, $data, $files, $classification) {
                $item = $this->manageable($post);
                $images = $item->images()->orderBy('sort_order')->get();
                $remove = $data['remove'] ?? [];
                abort_if(array_diff($remove, $images->pluck('image_url')->all()), 409);
                $remaining = $images->whereNotIn('image_url', $remove);
                $total = $remaining->count() + count($files);
                if ($total > max(4, $images->count()) || (! $total && $data['content'] === 'SL1:[]')) {
                    throw \Illuminate\Validation\ValidationException::withMessages(['content' => 'Cần nội dung hoặc ảnh và tối đa 4 ảnh cho mỗi bài.']);
                }
                $item->images()->whereIn('image_url', $remove)->delete();
                $position = $remaining->isEmpty() ? 0 : $remaining->max('sort_order') + 1;
                foreach ($files as $url) {
                    $item->images()->create(['image_url' => $url, 'sort_order' => $position++]);
                }
                $item->update(['content' => $data['content']] + $classification);
            });
        } catch (Throwable $error) {
            foreach ($files as $url) {
                $cloud->discard($url);
            }
            throw $error;
        }

        \App\Jobs\WarmCommunity::schedule($current->post_type === 'qa' ? $post : null);
        return response()->json($this->present($this->posts()->findOrFail($post)));
    }

    public function curriculum()
    {
        $grades = ReadCache::get('school', 'curriculum', 86400, function () {
            $subjects = DB::table('grade_subjects as gs')
                ->join('subjects as s', 's.code', '=', 'gs.subject_code')
                ->orderBy('s.name')->get(['gs.grade', 's.code', 's.name'])->groupBy('grade');

            return DB::table('grades')->orderBy('grade')->get()->map(fn ($grade) => [
                'grade' => $grade->grade, 'name' => $grade->name,
                'subjects' => $subjects->get($grade->grade, collect())->map(fn ($s) => ['code' => $s->code, 'name' => $s->name]),
            ]);
        });
        $response = response()->json($grades)->setPrivate()->setMaxAge(86400);
        $response->setEtag(hash('sha256', $response->getContent()));
        $response->isNotModified(request());

        return $response;
    }

    private function classification(Request $request, string $type): array
    {
        if ($type !== 'qa') {
            return [];
        }
        $data = $request->validate([
            'grade' => 'required|integer|between:1,12',
            'subject_code' => 'required|string|max:32',
        ], [
            'grade.*' => 'Hãy chọn lớp từ 1 đến 12.',
            'subject_code.*' => 'Hãy chọn môn học.',
        ]);
        if (! DB::table('grade_subjects')->where($data)->exists()) {
            throw \Illuminate\Validation\ValidationException::withMessages(['subject_code' => 'Môn học không phù hợp với lớp đã chọn.']);
        }

        return $data;
    }

    private function posts()
    {
        return $this->withActivity(Post::where('status', 'published'))
            ->addSelect(['subject_name' => DB::table('subjects')->select('name')->whereColumn('code', 'posts.subject_code')])
            ->withCount(['comments', 'comments as roots_count' => fn ($q) => $q->whereNull('parent_id')])
            ->with([
                'images',
                'comments' => fn ($q) => $this->withActivity($q)
                    ->whereNull('parent_id')->withCount('replies')->latest('id')->limit(2),
            ]);
    }

    public function hashtags(Request $request)
    {
        $request->validate(['tag' => ['nullable','string','regex:/^[\pL\pM\pN_]{1,64}$/u']]);
        $tag = mb_strtolower($request->input('tag') ?? '');
        $base = Hashtags::yearPosts()->whereIn('p.post_type',['qa','chat','confession']);
        $rankings = $request->boolean('hot') ? \App\Services\HomeRankings::get() : null;
        $rank = $rankings['tags'] ?? ReadCache::get('feed', 'tags:'.Daily::today()->year, 300, fn () =>
            (clone $base)->selectRaw('h.tag, count(*) as total')->groupBy('h.tag')
                ->orderByDesc('total')->orderBy('h.tag')->limit(10)->get());
        $related = $channels = [];
        if ($tag !== '') {
            $key = 'similar-tags:'.Daily::today()->year.':'.hash('sha256', $tag);
            [$channels, $related] = ReadCache::get('feed', $key, 600, function () use ($base, $tag) {
                $channels = (clone $base)->where('h.tag',$tag)->selectRaw("CASE WHEN p.post_type = 'confession' THEN 'chat' ELSE p.post_type END AS channel, count(*) as total")
                    ->groupBy('channel')->pluck('total','channel');
                $prefix = addcslashes(mb_substr(Str::ascii($tag, 'vi'),0,3),'\\%_').'%';
                $related = $base->leftJoin('post_hashtags as selected', fn ($join) =>
                    $join->on('selected.post_id','=','h.post_id')->where('selected.tag',$tag))
                    ->where('h.tag','<>',$tag)
                    ->where(fn ($q) => $q->whereNotNull('selected.post_id')->orWhere('h.normalized','like',$prefix))
                    ->selectRaw('h.tag, count(*) as total, count(selected.post_id) as shared')
                    ->groupBy('h.tag')->orderByDesc('shared')->orderByDesc('total')->orderBy('h.tag')->limit(8)->get();
                return [$channels, $related];
            });
        }

        return response()->json(['year'=>now('Asia/Ho_Chi_Minh')->year]+compact('rank','related','channels') + ($rankings ? ['rankings'=>array_diff_key($rankings, ['tags'=>true])] : []));
    }

    private function viewerKey(): string
    {
        $actor = $this->actor();
        return hash('sha256', json_encode([$actor, session('feed_guest'), Daily::today()->toDateString()]));
    }

    // The feed cursor and read ordering stay live. Cache only the rendered batch
    // for this actor, then restore the order chosen by BoardStream.
    private function batch($query, array $ids)
    {
        $sorted = $ids;
        sort($sorted);
        $key = 'batch:'.$this->viewerKey().':'.hash('sha256', implode(',', $sorted));
        $items = ReadCache::get('feed people school', $key, 30, fn () =>
            $query->whereKey($ids)->get()->mapWithKeys(fn ($post) =>
                [$post->id => $this->present($post) + ['track_read' => true]])->all());
        return collect($ids)->map(fn ($id) => $items[$id] ?? null)->filter()->values();
    }

    public function homeBoard(Request $request)
    {
        $query = $this->posts()->whereIn('post_type', ['chat', 'confession']);
        if ($request->user()) {
            [$ids] = \App\Services\BoardStream::page($request->user()->id, null, true);
            $items = $this->batch($query, $ids);
        } else {
            $items = ReadCache::get('feed people school', 'home:'.$this->viewerKey(), 30, fn () =>
                $query->latest('id')->limit(10)->get()->map(fn ($post) => $this->present($post) + ['track_read' => false]));
        }

        return response()->json(['items' => $items, 'rankings' => \App\Services\HomeRankings::get()])
            ->header('Cache-Control', 'private, no-store');
    }

    public function markBoardRead(Request $request)
    {
        $data = $request->validate(['ids'=>'required|array|max:30', 'ids.*'=>'integer|min:1']);
        $ids = Post::where('status','published')->whereIn('post_type',['chat','confession'])
            ->whereIn('id',$data['ids'])->pluck('id');
        DB::table('feed_reads')->insertOrIgnore($ids->map(fn ($id) => [
            'user_id'=>$request->user()->id, 'post_id'=>$id,
        ])->all());

        return response()->json(['ok'=>true]);
    }

    public function index(Request $request)
    {
        $request->validate([
            'type' => 'nullable|in:qa,chat,confession',
            'q' => 'nullable|string|max:150',
            'page' => 'integer|min:1|max:100000',
            'before' => 'nullable|integer|min:1',
        ]);
        $type = $request->input('type') ?: 'qa';
        $query = $this->posts()->whereIn('post_type', $type === 'chat' && $request->boolean('board') ? ['chat','confession'] : [$type]);
        if ($request->filled('post')) {
            $query->whereKey($request->integer('post'));
        }
        if ($request->filled('before')) {
            $query->where('id', '<', $request->integer('before'));
        }
        if (preg_match('/^#([\pL\pM\pN_]{1,64})$/u', $request->input('q') ?? '', $matches)) {
            $query->whereIn('posts.id', Hashtags::yearPosts()->where('h.tag',mb_strtolower($matches[1]))->select('h.post_id'));
        } elseif ($request->filled('q')) {
            $term = '%'.addcslashes($request->input('q'), '\\%_').'%';
            $query->where(fn ($q) => $q->where('title', 'ilike', $term)->orWhere('content', 'ilike', $term));
        }
        if ($type === 'qa') {
            $load = function () use ($query) {
                $page = $query->latest('id')->paginate(10);

                return [
                    'items' => $page->getCollection()->map(fn ($post) => $this->present($post)),
                    'more' => $page->hasMorePages(),
                    'last_page' => $page->lastPage(),
                ];
            };
            if (! $request->anyFilled(['post', 'q', 'before']) && $request->integer('page', 1) <= 100) {
                $key = 'qa:'.$this->viewerKey().':'.$request->integer('page', 1);

                return response()->json(ReadCache::get('feed people school', $key, 60, $load));
            }

            return response()->json($load());
        }

        if ($type === 'chat' && $request->boolean('board') && $request->user()
            && !$request->anyFilled(['post','q','before'])) {
            $request->validate(['cursor'=>'nullable|string|max:2048']);
            [$ids, $cursor] = \App\Services\BoardStream::page($request->user()->id, $request->input('cursor'));
            return response()->json([
                'items' => $this->batch($query, $ids),
                'more' => $cursor !== null,
                'cursor' => $cursor,
            ])->header('Cache-Control','private, no-store');
        }

        if ($type === 'chat' && !$request->user() && !$request->anyFilled(['post','q'])) {
            $key = 'public-board:'.$this->viewerKey().':'.(int) $request->boolean('board').':'.$request->integer('before');
            return response()->json(ReadCache::get('feed people school', $key, 30, fn () => $this->streamPosts($query)->getData(true)));
        }
        return $this->streamPosts($query);
    }

    private function streamPosts($query)
    {
        $rows = $query->latest('id')->limit(11)->get();

        return response()->json([
            'items' => $rows->take(10)->map(fn ($post) => $this->present($post)),
            'more' => $rows->count() > 10,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, FeedImages $cloud)
    {
        $actor = $this->actor();
        $data = $request->validate([
            'type' => 'required|in:qa,chat,confession',
            'content' => 'required|string|max:10000',
            'images' => 'sometimes|array|max:4',
            'images.*' => 'required|file|image|mimes:jpg,jpeg,png,webp|max:2048|dimensions:max_width=6000,max_height=6000',
        ], [
            'content.*' => 'Nội dung cần từ 1 đến 10.000 ký tự.',
            'images.*.*' => 'Chọn ảnh JPG, PNG hoặc WebP tối đa 2 MB, mỗi cạnh tối đa 6000 px.',
        ]);
        $pending = $request->routeIs('confessions.submit');
        if ($pending) $data['type']='confession';
        elseif ($data['type']==='confession') Access::check('confessions.publish');
        $classification = $this->classification($request, $data['type']);
        $files = [];
        try {
            foreach ($data['images'] ?? [] as $upload) {
                $files[] = $cloud->upload($upload->getRealPath());
            }
            $post = DB::transaction(function () use ($actor, $data, $files, $pending, $classification) {
                $post = Post::create($actor + $classification + [
                    'status' => $pending?'hidden':'published',
                    'post_type' => $data['type'],
                    'content' => $data['content'],
                    'is_anonymous' => $data['type'] === 'confession',
                ]);
                foreach ($files as $i => $url) {
                    $post->images()->create(['image_url' => $url, 'sort_order' => $i]);
                }

                if ($pending) {
                    DB::table('confession_reviews')->insert(['post_id'=>$post->id]);
                } else {
                    if($post->post_type==='confession') \App\Services\Confessions::number($post,[$post]);
                    \App\Services\SocialActivity::mention($post);
                    Daily::record($post->user_id,'create_post',$post->id);
                    if ($post->post_type==='qa') Daily::record($post->user_id,'create_qa',$post->id);
                }
                return $post;
            });
        } catch (Throwable $error) {
            foreach ($files as $url) {
                $cloud->discard($url);
            }
            throw $error;
        }

        if ($pending) return response()->json(['pending'=>true],202);
        \App\Jobs\WarmCommunity::schedule($post->post_type === 'qa' ? $post->id : null);
        return response()->json($this->present($this->posts()->findOrFail($post->id)), 201)
            ->header('X-Activity', \App\Services\SocialActivity::recipients($post));
    }

    public function question(int $id, \App\Services\RelatedQuestions $related)
    {
        $post = $this->posts()->where('post_type', 'qa')->findOrFail($id);

        return response()->json([
            'question' => $this->present($post),
            'related' => $related->forPost($post),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function mine(Request $request, ?int $id = null)
    {
        $request->validate(['type' => 'sometimes|in:chat', 'before' => 'integer|min:1', 'page' => 'integer|min:1|max:100000']);
        if ($id !== null) {
            \App\Models\User::where('status', 'active')->findOrFail($id);
        }
        $posts = $this->posts()->where('user_id', $id ?? $request->user()->id)
            ->when($id !== null, fn ($q) => $q->where('is_anonymous', false))
            ->where('post_type', 'chat');
        if ($request->boolean('stream')) {
            if ($request->filled('before')) {
                $posts->where('id', '<', $request->integer('before'));
            }

            return $this->streamPosts($posts);
        }
        $posts = $posts->latest('id')->paginate(10);
        $posts->through(fn ($post) => $this->present($post));

        return response()->json($posts)->header('Cache-Control', 'private, no-store');
    }

    public function cloudMedia(string $key, FeedImages $cloud)
    {
        $url = FeedImages::PREFIX.$key;
        $publicPhoto = \App\Models\User::where('status', 'active')
            ->whereHas('profile', fn ($q) => $q->where(fn ($p) => $p->where('avatar', $url)->orWhere('cover_image', $url)))->exists();
        $medal = DB::table('badges as b')->join('competition_medals as m','b.id','=','m.badge_id')
            ->join('competitions as c','c.id','=','m.competition_id')->where('b.image_url',$url)->first(['c.status','c.creator_id']);
        $medalVisible=$medal && (in_array($medal->status,['open','ongoing','finished']) ||
            in_array('competition.manage',Access::rights(request()->user())) ||
            ($medal->creator_id===request()->user()?->id && in_array('competition.create',Access::rights(request()->user()))));
        abort_unless($medalVisible || $publicPhoto || DB::table('clubs')->where('logo',$url)->exists() || DB::table('club_post_images')->where('image_url',$url)->exists() || Post::where('status', 'published')
            ->whereHas('images', fn ($q) => $q->where('image_url', FeedImages::PREFIX.$key))->exists()
            || (in_array('confessions.publish', Access::rights(request()->user())) &&
                DB::table('post_images as i')->join('confession_reviews as r','r.post_id','=','i.post_id')
                    ->whereNull('r.approved')->where('i.image_url',$url)->exists()), 404);

        try {
            // Keys are immutable. Revalidate access above before allowing browser reuse.
            $thumb = request()->boolean('thumb');
            $response = response('', 200, [
                'Cache-Control' => 'private, no-cache, must-revalidate',
                'X-Content-Type-Options' => 'nosniff',
            ])->setEtag($thumb ? 'thumb-'.$key : $key);
            if ($response->isNotModified(request())) {
                return $response;
            }
            $bytes = $cloud->read($key, $thumb);
        } catch (Throwable) {
            abort(502);
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        abort_unless(in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true), 502);

        return $response->header('Content-Type', $mime)->setContent($bytes);
    }

    public function media(string $file)
    {
        abort_unless(Post::where('status', 'published')
            ->whereHas('images', fn ($q) => $q->where('image_url', '/api/v1/media/'.$file))->exists(), 404);

        $disk = Storage::disk('local');
        $path = 'feed/'.$file;
        abort_unless($disk->exists($path), 404);
        $response = $disk->response($path, null, [
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-cache, must-revalidate',
        ]);
        $response->setEtag($file.'-'.$disk->lastModified($path).'-'.$disk->size($path));
        $response->isNotModified(request());

        return $response;
    }

    public function names(Request $request)
    {
        $request->validate(['q' => 'nullable|string|max:50']);
        $term = addcslashes($request->input('q') ?? '', '\\%_').'%';

        return DB::table('users')->where('status', 'active')->where('username', 'ilike', $term)
            ->orderBy('username')->limit(7)->pluck('username');
    }

    public function context(Post $post, int $id)
    {
        abort_unless($post->status === 'published', 404);
        $ids = DB::select(<<<'SQL'
            WITH RECURSIVE chain AS (
                SELECT id,parent_id FROM post_comments WHERE deleted_at IS NULL AND post_id = ? AND id = ?
                UNION
                SELECT c.id,c.parent_id FROM post_comments c JOIN chain ON c.id = chain.parent_id WHERE c.post_id = ?
            ) SELECT id FROM chain ORDER BY id
        SQL, [$post->id, $id, $post->id]);
        abort_unless($ids, 404);
        $rows = $this->withActivity($post->comments())->withCount('replies')
            ->whereIn('id', array_column($ids, 'id'))->orderBy('id')->get();

        return response()->json($rows->map(fn ($comment) => $this->present($comment, $post)))
            ->header('Cache-Control', 'private, no-store');
    }

    public function comments(Request $request, Post $post)
    {
        abort_unless($post->status === 'published', 404);
        $request->validate([
            'before' => 'nullable|integer|min:1',
            'parent_id' => 'nullable|integer|min:1',
        ]);
        $query = $this->withActivity($post->comments())->withCount('replies')
            ->where('parent_id', $request->input('parent_id'));
        if ($request->filled('before')) {
            $query->where('id', '<', $request->integer('before'));
        }
        $rows = $query->latest('id')->limit(6)->get();

        return response()->json([
            'items' => $rows->take(5)->map(fn ($comment) => $this->present($comment, $post)),
            'more' => $rows->count() > 5,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function comment(Request $request, Post $post)
    {
        abort_unless($post->status === 'published', 404);
        $data = $request->validate([
            'content' => 'required|string|max:3000',
            'parent_id' => ['nullable', 'integer', 'min:1', \Illuminate\Validation\Rule::exists('post_comments', 'id')
                ->where('post_id', $post->id)->whereNull('deleted_at')],
        ], [
            'content.*' => 'Bình luận cần từ 1 đến 3.000 ký tự.',
        ]);
        $comment = DB::transaction(function () use ($request, $post, $data) {
            if (!empty($data['parent_id'])) $post->comments()->lockForUpdate()->findOrFail($data['parent_id']);
            $comment = $post->comments()->create(['user_id' => $request->user()->id] + $data);
            Daily::record($comment->user_id,'create_comment',$comment->id);
            \App\Services\SocialActivity::mention($comment);
            return $comment;
        });
        $comment->load(['user:id,username','user.roles:id,name','user.club:clubs.id,clubs.name,clubs.logo','user.profile:user_id,full_name,avatar,birthday']);

        return response()->json($this->present($comment, $post), 201)
            ->header('X-Activity', \App\Services\SocialActivity::recipients($comment));
    }

    public function postLike(Post $post)
    {
        abort_unless($post->status === 'published', 404);

        return $this->like($post);
    }

    public function manageComment(Request $request, int $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $postId = PostComment::findOrFail($id)->post_id;
            $post = Post::where('status', 'published')->lockForUpdate()->findOrFail($postId);
            $comment = $post->comments()->lockForUpdate()->findOrFail($id);
            abort_unless($this->canManage($comment), 403);
            if ($request->isMethod('delete')) {
                ReportController::removeComment($comment);
                return response()->json($this->present($this->posts()->findOrFail($postId)));
            }
            $data = $request->validate(['content'=>'required|string|max:3000']);
            $comment->update($data);
            DB::table('mentions')->where('comment_id', $id)->delete();
            \App\Services\SocialActivity::mention($comment);
            return response()->json($data)->header('X-Activity', \App\Services\SocialActivity::recipients($comment));
        });
    }

    public function commentLike(PostComment $comment)
    {
        abort_unless($comment->post->status === 'published', 404);

        return $this->like($comment);
    }

    private function like(Post|PostComment $item)
    {
        abort_unless(request()->user(), 401);
        $actor = $this->actor();
        abort_if($item->user_id === $actor['user_id'] || ($item->guest_id && $item->guest_id === session('feed_guest')), 403);
        if (request()->isMethod('put')) {
            DB::transaction(function () use ($item, $actor) {
                $like = $item->likes()->firstOrCreate($actor);
                if ($like->wasRecentlyCreated) {
                    \App\Services\LikeReward::record($item, $actor['user_id']);
                    if ($item instanceof Post) Daily::record($actor['user_id'], 'like_post', $item->id);
                }
            }, 3);
        } else {
            $item->likes()->where($actor)->delete();
        }

        return response()->json([
            'likes' => $item->likes()->count(),
            'liked' => $item->likes()->where($actor)->exists(),
        ])->header('X-Activity', \App\Services\SocialActivity::signal([$item->user_id]));
    }
}
