<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CompetitionOption extends Model
{
    protected $fillable = [
        'question_id', 'option_label', 'option_text', 'is_correct',
    ];

    protected function casts(): array
    {
        return [
            'is_correct' => 'boolean',
        ];
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(CompetitionQuestion::class, 'question_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(CompetitionAnswer::class, 'selected_option_id');
    }
}
