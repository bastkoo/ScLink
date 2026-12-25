<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Post extends Model
{
    protected $hidden = ['guest_id'];

    protected $fillable = [
        'guest_id',
        'user_id', 'post_type', 'grade', 'subject_code', 'title', 'content', 'is_anonymous', 'status',
    ];

    protected static function booted(): void
    {
        static::saved(function (Post $post) {
            if ($post->wasRecentlyCreated || $post->wasChanged(['title', 'content'])) {
                \App\Services\Hashtags::sync($post);
            }
        });
    }

    protected function casts(): array
    {
        return [
            'is_anonymous' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(PostComment::class, 'post_id');
    }

    public function likes(): HasMany
    {
        return $this->hasMany(PostLike::class, 'post_id');
    }

    public function images(): HasMany
    {
        return $this->hasMany(PostImage::class, 'post_id');
    }

    public function likedBy(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'post_likes')
            ->withPivot('id', 'created_at');
    }
}
