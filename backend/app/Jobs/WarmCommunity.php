<?php

namespace App\Jobs;

use App\Models\Post;
use App\Services\HomeRankings;
use App\Services\RelatedQuestions;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Queue;
use Throwable;

final class WarmCommunity implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public int $backoff = 5;

    public function __construct(public ?int $question = null)
    {
    }

    public static function schedule(?int $question = null): void
    {
        if (app()->runningUnitTests() || !config('queue.warm_community')) {
            return;
        }
        try {
            Queue::connection('redis')->push(new self($question), '', 'scholink-warm');
        } catch (Throwable $exception) {
            // Reads compute missing entries on demand even if the queue is down.
            report($exception);
        }
    }

    public function handle(RelatedQuestions $related): void
    {
        HomeRankings::get();
        if ($this->question) {
            $post = Post::where('status', 'published')->where('post_type', 'qa')->find($this->question);
            if ($post) {
                $related->forPost($post);
            }
        }
    }
}
