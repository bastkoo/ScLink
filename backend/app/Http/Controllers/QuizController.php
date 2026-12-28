<?php

namespace App\Http\Controllers;

use App\Services\CompetitionAwards;
use App\Services\Daily;
use Illuminate\Http\Request;
use App\Services\ReadCache;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QuizController extends Controller
{
    public function play(Request $request, int $id)
    {
        $data = $request->validate([
            'action' => 'required|in:start,answer',
            'question_id' => 'required_if:action,answer|integer',
            'value' => 'nullable|string|max:4000',
        ]);
        $key = ['competition_id' => $id, 'user_id' => $request->user()->id];

        return DB::transaction(function () use ($data, $key, $id) {
            $race = DB::table('competitions')->where('format','quiz')->sharedLock()->find($id);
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
            $entered = Carbon::parse($race->start_at, 'UTC');
            abort_if($now->lt($entered), 409);
            $questions = DB::table('competition_questions')->where('competition_id', $id)
                ->when($race->live_question_ids, fn($q)=>$q->whereIn('id',json_decode($race->live_question_ids,true)), fn($q)=>$q->whereNull('archived_at'))
                ->orderBy('sort_order')->orderBy('id')->get();
            abort_if($questions->isEmpty(), 409);
            if (! $attempt) {
                abort_if($closed || $data['action'] !== 'start' || $registration->status !== 'registered', 409);
                $attempts->insert($key + ['saved_ms' => 0, 'started_at' => $now, 'created_at' => $now, 'updated_at' => $now, 'status' => 'in_progress']);
                $attempt = $attempts->first();
            }
            abort_unless($attempt->status === 'in_progress', 409);
            if ($closed) {
                return $this->finish($attempt, Carbon::parse($race->end_at, 'UTC'));
            }
            foreach ($questions as $index => $q) {
                $until = $entered->copy()->addSeconds($q->time_seconds);
                if ($now->gte($until)) {
                    $entered = $until;
                    continue;
                }
                $saved = DB::table('competition_answers')->where('submission_id', $attempt->id)->where('question_id', $q->id)->exists();
                $respond = $data['action'] === 'answer' && (int) $data['question_id'] === $q->id;
                $remaining = $until->getTimestampMs() - $now->getTimestampMs();
                $timing = ['number' => $index + 1, 'total' => $questions->count(), 'seconds' => (int) ceil($remaining / 1000),
                    'remaining_ms' => $remaining, 'duration' => $q->time_seconds];
                if ($saved) {
                    return $timing + ['waiting' => true];
                }
                $options = DB::table('competition_options')->where('question_id', $q->id)->orderBy('option_label')->get();
                if (! $respond) {
                    return $timing + ['question' => ['id' => $q->id, 'text' => $q->question_text, 'points' => $q->points,
                        'options' => $options->map(fn ($o) => ['id' => $o->id, 'label' => $o->option_label.'. '.$o->option_text])]];
                }
                $value = trim($data['value'] ?? '');
                if ($value === '') {
                    throw ValidationException::withMessages(['value' => 'Vui lòng nhập câu trả lời.']);
                }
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
                DB::table('competition_answers')->insert(['submission_id' => $attempt->id, 'question_id' => $q->id,
                    'selected_option_id' => $option?->id, 'answer_text' => $q->question_type === 'text' && $value !== '' ? $value : null,
                    'is_correct' => $correct, 'earned_points' => $correct ? $q->points : 0, 'created_at' => $now, 'updated_at' => $now]);
                $attempts->update(['saved_ms' => (int) $attempt->saved_ms + $remaining, 'waiting_until' => $until, 'updated_at' => $now]);
                if ($index + 1 === $questions->count()) {
                    return $this->finish($attempt, $now);
                }

                return $timing + ['waiting' => true];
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
        $race = DB::table('competitions')->where('format','quiz')->whereIn('status', ['open', 'ongoing', 'finished'])->find($id);
        abort_unless($race, 404);
        $ended = $race->status === 'finished' || now('UTC')->gte($race->end_at);

        if ($ended) {
            CompetitionAwards::distribute(contest: $id);
        }
        $user = $request->user();
        $upcoming = ! $ended && now('UTC')->lt($race->start_at);
        $registered = $user && DB::table('competition_registrations')
            ->where(['competition_id' => $id, 'user_id' => $user->id])
            ->where('status', 'registered')->exists();
        $lobby = [];
        if ($upcoming) {
            $limit = min($race->max_participants, max(24, $request->integer('limit', 24)));
            [$count, $players] = ReadCache::get('roster', "players:$id:$limit", 15, function () use ($id, $limit) {
                $entries = DB::table('competition_registrations as r')
                    ->where('r.competition_id', $id)->where('r.status', 'registered');
                $count = $entries->count();
                $players = $entries->join('users as u', 'u.id', '=', 'r.user_id')
                    ->leftJoin('user_profiles as p', 'p.user_id', '=', 'u.id')
                    ->orderBy('r.registered_at')->orderBy('r.user_id')->limit($limit)
                    ->get(['r.user_id', 'u.username as name', 'p.avatar']);
                return [$count, $players];
            });
            if ($registered && $players->count() < $count && !$players->contains('user_id', $user->id)) {
                $players = $players->take($limit - 1)->prepend((object) ['user_id' => $user->id,
                        'name' => $user->username, 'avatar' => $user->profile?->avatar]);
            }
            $players = $players->map(fn ($player) => (array) $player + ['mine' => $player->user_id === $user?->id])
                ->sortByDesc('mine')->values();
            $lobby = ['players' => $players, 'occupied' => $count, 'capacity' => $race->max_participants,
                'signedIn' => $user !== null, 'open' => $race->status === 'open'];
        }
        $standings = $ended ? ReadCache::get('races people results', 'final:'.$id, 3600, fn () => CompetitionAwards::standings($race)->take(15)) : ($upcoming ? collect() : CompetitionAwards::standings($race));
        $rows = $standings->map(function ($row) use ($user) {
            $row['mine'] = $row['user_id'] === $user?->id;

            return $row;
        });
        return [
            'title' => $race->title, 'ended' => $ended,
            'upcoming' => $upcoming,
            ...$lobby,
            'serverTime' => now()->getTimestampMs(),
            'end' => Carbon::parse($race->end_at, 'UTC')->toIso8601String(),
            'start' => Carbon::parse($race->start_at, 'UTC')->toIso8601String(),
            'description' => $race->description,
            'rules_text' => $race->rules_text,
            'registered' => $registered,
            'rows' => $ended ? $rows->take(15) : $rows,
        ];
    }
}
