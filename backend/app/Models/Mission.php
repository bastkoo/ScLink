<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Mission extends Model
{
    protected $fillable = [
        'title', 'description', 'mission_type', 'action_type', 'target_count', 'reward_stars', 'is_active', 'start_at', 'end_at',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'start_at' => 'datetime',
            'end_at' => 'datetime',
        ];
    }

    public function userMissions(): HasMany
    {
        return $this->hasMany(UserMission::class, 'mission_id');
    }
}
