<?php

namespace App\Http\Controllers;

use App\Models\Post;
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

        return $query->with('user:id,username')->withCount('likes')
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
            'author' => $anonymous && $sameAuthor ? 'Ẩn danh' : ($item->user?->username ?? 'Khách'),
            'content' => $item->content,
            'created_at' => $item->created_at,
            'likes' => (int) $item->likes_count,
            'liked' => (bool) $item->liked,
        ];

        return $parent ? $data + [
            'parent_id' => $item->parent_id,
            'replies' => (int) $item->replies_count,
        ] : $data + [
            'preview' => $post->comments->map(fn ($comment) => $this->present($comment, $post)),
            'roots' => $post->roots_count,
            'title' => $post->title,
            'type' => $post->post_type,
            'images' => $post->images->sortBy('sort_order')->pluck('image_url')->values(),
            'comments' => $post->comments_count,
        ];
    }

    private function posts()
    {
        return $this->withActivity(Post::where('status', 'published'))
            ->withCount(['comments', 'comments as roots_count' => fn ($q) => $q->whereNull('parent_id')])
            ->with([
                'images',
                'comments' => fn ($q) => $this->withActivity($q)
                    ->whereNull('parent_id')->withCount('replies')->latest('id')->limit(2),
            ]);
    }

    public function index(Request $request)
    {
        $request->validate([
            'type' => 'nullable|in:qa,chat,confession',
            'q' => 'nullable|string|max:150',
            'before' => 'nullable|integer|min:1',
        ]);
        $query = $this->posts();
        if ($request->filled('type')) {
            $query->where('post_type', $request->input('type'));
        }
        if ($request->filled('before')) {
            $query->where('id', '<', $request->integer('before'));
        }
        if ($request->filled('q')) {
            $term = '%'.addcslashes($request->input('q'), '\\%_').'%';
            $query->where(fn ($q) => $q->where('title', 'ilike', $term)->orWhere('content', 'ilike', $term));
        }
        $rows = $query->latest('id')->limit(16)->get();

        return response()->json([
            'items' => $rows->take(15)->map(fn ($post) => $this->present($post)),
            'more' => $rows->count() > 15,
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
        $files = [];
        try {
            foreach ($data['images'] ?? [] as $upload) {
                $files[] = $cloud->upload($upload->getRealPath());
            }
            $post = DB::transaction(function () use ($actor, $data, $files) {
                $post = Post::create($actor + [
                    'post_type' => $data['type'],
                    'content' => $data['content'],
                    'is_anonymous' => $data['type'] === 'confession',
                ]);
                foreach ($files as $i => $url) {
                    $post->images()->create(['image_url' => $url, 'sort_order' => $i]);
                }

                return $post;
            });
        } catch (Throwable $error) {
            foreach ($files as $url) {
                $cloud->discard($url);
            }
            throw $error;
        }

        return response()->json($this->present($this->posts()->findOrFail($post->id)), 201);
    }

    public function cloudMedia(string $key, FeedImages $cloud)
    {
        abort_unless(Post::where('status', 'published')
            ->whereHas('images', fn ($q) => $q->where('image_url', FeedImages::PREFIX.$key))->exists(), 404);

        try {
            $bytes = $cloud->read($key);
        } catch (Throwable) {
            abort(502);
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        abort_unless(in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true), 502);

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function media(string $file)
    {
        abort_unless(Post::where('status', 'published')
            ->whereHas('images', fn ($q) => $q->where('image_url', '/api/v1/media/'.$file))->exists(), 404);

        return Storage::disk('local')->response('feed/'.$file, null, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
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
                ->where('post_id', $post->id)],
        ], [
            'content.*' => 'Bình luận cần từ 1 đến 3.000 ký tự.',
        ]);
        $comment = $post->comments()->create($this->actor() + $data);
        $comment->load('user:id,username');

        return response()->json($this->present($comment, $post), 201);
    }

    public function postLike(Post $post)
    {
        abort_unless($post->status === 'published', 404);

        return $this->like($post);
    }

    public function commentLike(PostComment $comment)
    {
        abort_unless($comment->post->status === 'published', 404);

        return $this->like($comment);
    }

    private function like(Post|PostComment $item)
    {
        $actor = $this->actor();
        if (request()->isMethod('put')) {
            $item->likes()->firstOrCreate($actor);
        } else {
            $item->likes()->where($actor)->delete();
        }

        return response()->json([
            'likes' => $item->likes()->count(),
            'liked' => $item->likes()->where($actor)->exists(),
        ]);
    }
}
