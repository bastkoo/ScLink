<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserProfile extends Model
{
    protected $fillable = [
        'user_id', 'full_name', 'avatar', 'cover_image', 'birthday', 'gender', 'bio', 'school_id', 'class_id',
    ];

    protected function casts(): array
    {
        return [
            'birthday' => 'date',
            'birthday_changed_on' => 'date',
        ];
    }

    public function birthdayLockedUntil(User $account): ?string
    {
        if (! $this->birthday) {
            return null;
        }

        $since = $this->birthday_changed_on?->copy()
            ?? $account->created_at?->copy()->timezone('Asia/Ho_Chi_Minh');
        $next = $since?->addYearNoOverflow()->toDateString();

        return $next && $next > now('Asia/Ho_Chi_Minh')->toDateString() ? $next : null;
    }

    public function celebratesToday(): bool
    {
        return $this->birthday?->format('m-d') === now('Asia/Ho_Chi_Minh')->format('m-d');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function school(): BelongsTo
    {
        return $this->belongsTo(School::class, 'school_id');
    }

    public function classRoom(): BelongsTo
    {
        return $this->belongsTo(ClassRoom::class, 'class_id');
    }
}
