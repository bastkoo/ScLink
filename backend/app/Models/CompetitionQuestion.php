<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CompetitionQuestion extends Model
{
    protected $fillable = [
        'competition_id', 'question_text', 'question_type', 'points', 'sort_order',
    ];

    public function competition(): BelongsTo
    {
        return $this->belongsTo(Competition::class, 'competition_id');
    }

    public function options(): HasMany
    {
        return $this->hasMany(CompetitionOption::class, 'question_id');
    }

    public function textAnswers(): HasMany
    {
        return $this->hasMany(CompetitionTextAnswer::class, 'question_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(CompetitionAnswer::class, 'question_id');
    }
}
