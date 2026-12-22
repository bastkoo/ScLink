<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Competition extends Model
{
    protected $fillable = [
        'creator_id', 'title', 'description', 'thumbnail', 'max_participants', 'start_at', 'end_at', 'duration_minutes', 'status',
    ];

    protected function casts(): array
    {
        return [
            'start_at' => 'datetime',
            'end_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(CompetitionQuestion::class, 'competition_id');
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(CompetitionRegistration::class, 'competition_id');
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(CompetitionSubmission::class, 'competition_id');
    }

    public function participants(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'competition_registrations')
            ->withPivot('id', 'registered_at', 'status');
    }
}
