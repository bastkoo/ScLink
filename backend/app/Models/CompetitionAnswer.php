<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CompetitionAnswer extends Model
{
    protected $fillable = [
        'submission_id', 'question_id', 'selected_option_id', 'answer_text', 'is_correct', 'earned_points',
    ];

    protected function casts(): array
    {
        return [
            'is_correct' => 'boolean',
            'earned_points' => 'decimal:2',
        ];
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(CompetitionSubmission::class, 'submission_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(CompetitionQuestion::class, 'question_id');
    }

    public function selectedOption(): BelongsTo
    {
        return $this->belongsTo(CompetitionOption::class, 'selected_option_id');
    }
}
