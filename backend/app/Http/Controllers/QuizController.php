<?php

namespace App\Http\Controllers;

use App\Services\Daily;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QuizController extends Controller
{
    private function deadline($race, $attempt): Carbon
    {
        return Carbon::parse($attempt->started_at, 'UTC')->addMinutes($race->duration_minutes)
            ->min(Carbon::parse($race->end_at, 'UTC'));
    }

    public function play(Request $request, int $id)
    {
        $data = $request->validate([
            'action' => 'required|in:start,answer',
            'question_id' => 'required_if:action,answer|integer',
            'value' => 'nullable|string|max:4000',
        ]);
        $key = ['competition_id' => $id, 'user_id' => $request->user()->id];

        return DB::transaction(function () use ($data, $key, $id) {
            $race = DB::table('competitions')->sharedLock()->find($id);
            abort_unless($race && in_array($race->status, ['open', 'ongoing', 'finished']), 404);
            $registration = DB::table('competition_registrations')->where($key)->lockForUpdate()->first();
            abort_unless($registration && $registration->status !== 'cancelled', 403);
            $attempts = DB::table('competition_submissions')->where($key);
            $attempt = $attempts->first();
            if ($attempt && $attempt->status === 'graded') {
                return ['score' => (float) $attempt->score];
            }
            $now = now('UTC');
            $closed = $race->status === 'finished' || $now->gte($race->end_at);
            abort_if($race->status !== 'ongoing' && $now->lt($race->start_at), 409);
            $questions = DB::table('competition_questions')->where('competition_id', $id)->orderBy('sort_order')->orderBy('id')->get();
            abort_if($questions->isEmpty(), 409);
            if (! $attempt) {
                abort_if($closed || $data['action'] !== 'start' || $registration->status !== 'registered', 409);
                $attempts->insert($key + ['started_at' => $now, 'created_at' => $now, 'updated_at' => $now, 'status' => 'in_progress']);
                $attempt = $attempts->first();
            }
            abort_unless($attempt->status === 'in_progress', 409);
            $deadline = $this->deadline($race, $attempt);
            if ($closed || $now->gte($deadline)) {
                return $this->finish($attempt, $deadline);
            }
            $saved = DB::table('competition_answers')->where('submission_id', $attempt->id)->get()->keyBy('question_id');
            $entered = Carbon::parse($attempt->started_at, 'UTC');
            $respond = $data['action'] === 'answer';
            foreach ($questions as $index => $q) {
                if ($previous = $saved->get($q->id)) {
                    $entered = Carbon::parse($previous->created_at, 'UTC')->max($entered);

                    continue;
                }
                $until = $entered->copy()->addSeconds($q->time_seconds)->min($deadline);
                $expired = $now->gte($until);
                $options = DB::table('competition_options')->where('question_id', $q->id)->orderBy('option_label')->get();
                if (! $expired && (! $respond || (int) $data['question_id'] !== $q->id)) {
                    return ['number' => $index + 1, 'total' => $questions->count(), 'seconds' => $until->timestamp - $now->timestamp,
                        'question' => ['id' => $q->id, 'text' => $q->question_text, 'points' => $q->points,
                            'options' => $options->map(fn ($o) => ['id' => $o->id, 'label' => $o->option_label.'. '.$o->option_text])]];
                }
                $value = $expired ? '' : trim($data['value'] ?? '');
                $option = null;
                $correct = false;
                if ($value !== '' && $q->question_type === 'choice') {
                    $option = $options->first(fn ($o) => (string) $o->id === $value);
                    if (! $option) {
                        throw ValidationException::withMessages(['value' => 'Lựa chọn không hợp lệ.']);
                    }
                    $correct = $option->is_correct;
                } elseif ($value !== '') {
                    $correct = DB::table('competition_text_answers')->where('question_id', $q->id)->get()
                        ->contains(fn ($k) => $k->match_mode === 'exact' ? $value === $k->correct_answer :
                            str($value)->squish()->lower()->toString() === str($k->correct_answer)->squish()->lower()->toString());
                }
                $entered = $expired ? $until : $now;
                DB::table('competition_answers')->insert(['submission_id' => $attempt->id, 'question_id' => $q->id,
                    'selected_option_id' => $option?->id, 'answer_text' => $q->question_type === 'text' && $value !== '' ? $value : null,
                    'is_correct' => $correct, 'earned_points' => $correct ? $q->points : 0, 'created_at' => $entered, 'updated_at' => $now]);
                $respond = false;
            }

            return $this->finish($attempt, $entered);
        });
    }

    private function finish($attempt, Carbon $time): array
    {
        $score = (float) DB::table('competition_answers')->where('submission_id', $attempt->id)->sum('earned_points');
        DB::table('competition_submissions')->where('id', $attempt->id)->update(['score' => $score, 'status' => 'graded', 'submitted_at' => $time, 'updated_at' => now()]);
        DB::table('competition_registrations')->where(['competition_id' => $attempt->competition_id, 'user_id' => $attempt->user_id])->update(['status' => 'completed']);
        if ($time->isSameDay(now())) {
            Daily::record($attempt->user_id, 'complete_competition', $attempt->competition_id);
        }

        return compact('score');
    }

    public function board(Request $request, int $id)
    {
        $race = DB::table('competitions')->whereIn('status', ['open', 'ongoing', 'finished'])->find($id);
        abort_unless($race, 404);
        $entries = DB::table('competition_submissions as s')->where('s.competition_id', $id);
        // Include timed-out drafts at their cutoff even if the participant closed the tab.
        $cutoff = "LEAST(s.started_at + interval '".(int) $race->duration_minutes." minutes', ?::timestamp)";
        $rows = $entries->join('users as u', 'u.id', '=', 's.user_id')
            ->whereIn('s.status', ['graded', 'in_progress'])
            ->select('u.username', 's.user_id', 's.started_at')
            ->selectRaw("COALESCE(s.submitted_at,LEAST($cutoff, ?::timestamp)) as done, CASE WHEN s.status='graded' THEN s.score ELSE (SELECT COALESCE(SUM(earned_points),0) FROM competition_answers WHERE submission_id=s.id) END AS total", [$race->end_at, now()])
            ->get()->map(fn ($r) => ['name' => $r->username, 'mine' => $r->user_id === $request->user()?->id, 'score' => (float) $r->total,
                'seconds' => strtotime($r->done) - strtotime($r->started_at)])
            ->sortBy([['score', 'desc'], ['seconds', 'asc'], ['name', 'asc']])->values();

        $ended = $race->status === 'finished' || now('UTC')->gte($race->end_at);

        return ['title' => $race->title, 'ended' => $ended, 'rows' => $ended ? $rows->take(3) : $rows];
    }
}
