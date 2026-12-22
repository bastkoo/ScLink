<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class School extends Model
{
    protected $fillable = [
        'name', 'address', 'description',
    ];

    public function classes(): HasMany
    {
        return $this->hasMany(ClassRoom::class, 'school_id');
    }

    public function profiles(): HasMany
    {
        return $this->hasMany(UserProfile::class, 'school_id');
    }
}
