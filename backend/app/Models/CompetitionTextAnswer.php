<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CompetitionTextAnswer extends Model
{
    protected $fillable = [
        'question_id', 'correct_answer', 'match_mode',
    ];

    public function question(): BelongsTo
    {
        return $this->belongsTo(CompetitionQuestion::class, 'question_id');
    }
}
