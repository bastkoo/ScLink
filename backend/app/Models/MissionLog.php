<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MissionLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = [
        'user_mission_id', 'action_type', 'reference_id',
    ];

    public function userMission(): BelongsTo
    {
        return $this->belongsTo(UserMission::class, 'user_mission_id');
    }
}
