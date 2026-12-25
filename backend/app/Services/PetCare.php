<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PetCare
{
    public const UNLOCK = 1000;

    private static function pets(int $id, bool $selectedOnly = false)
    {
        $pets = DB::table('user_pets as up')->join('pets as p', 'up.pet_id', '=', 'p.id')
            ->where('up.user_id', $id)->when($selectedOnly, fn ($q) => $q->where('up.selected', true))
            ->orderBy('p.id')->get(['up.selected', 'p.id', 'p.name', 'p.species', 'p.level_two', 'p.level_three', 'up.visible', 'up.fed']);
        foreach ($pets as $pet) {
            $pet->level = $pet->fed >= $pet->level_two + $pet->level_three ? 3 : ($pet->fed >= $pet->level_two ? 2 : 1);
        }

        return $pets;
    }

    public static function publicPet(int $id): ?array
    {
        $pet = self::pets($id, true)->first();

        return $pet?->visible ? ['species' => $pet->species, 'level' => $pet->level, 'name' => $pet->name] : null;
    }

    public static function balance(int $id): int
    {
        return (int) DB::table('bean_transactions')->where('user_id', $id)->sum('amount');
    }

    public static function sch(int $id): int
    {
        return (int) DB::table('user_points')->where('user_id', $id)->value('sch_points');
    }

    public static function state(int $id): array
    {
        $owned = self::pets($id);
        $pet = $owned->firstWhere('selected', true);
        $sch = self::sch($id);

        return ['pet' => $pet, 'beans' => self::balance($id), 'unlock' => self::UNLOCK, 'sch' => $sch,
            'owned' => $owned, 'choices' => ReadCache::get('pets', 'pet-catalog', 86400, fn () => DB::table('pets')->orderBy('id')->get(['id', 'name', 'species', 'level_two', 'level_three']))->whereNotIn('id', $owned->pluck('id'))->values()];
    }

    public static function grant(int $id, int $amount, string $reference): bool
    {
        return DB::transaction(function () use ($id, $amount, $reference) {
            DB::table('users')->where('id', $id)->lockForUpdate()->firstOrFail();

            return (bool) DB::table('bean_transactions')->insertOrIgnore(['user_id' => $id, 'kind' => 'grant', 'amount' => $amount,
                'event_key' => "grant:$id:$reference", 'created_at' => now()]);
        });
    }

    public static function perform(int $id, array $data): array
    {
        return DB::transaction(function () use ($id, $data) {
            DB::table('users')->where('id', $id)->lockForUpdate()->firstOrFail();
            $pet = self::pets($id, true)->first();
            $query = DB::table('user_pets')->where('user_id', $id);
            $target = (clone $query)->where('pet_id', $data['pet_id']);
            if ($data['action'] === 'adopt') {
                abort_if($target->exists(), 409);
                $paid = DB::table('user_points')->where('user_id', $id)->where('sch_points', '>=', self::UNLOCK)
                    ->decrement('sch_points', self::UNLOCK, ['updated_at' => now()]);
                if (! $paid) {
                    throw ValidationException::withMessages(['pet' => 'Bạn cần 1.000 Sch để đổi thú cưng.']);
                }
                DB::table('point_transactions')->insert([
                    'user_id' => $id, 'point_type' => 'sch', 'transaction_type' => 'deduct',
                    'amount' => self::UNLOCK, 'balance_after' => self::sch($id),
                    'reference_type' => 'pet', 'reference_id' => $data['pet_id'],
                    'reason' => 'Đổi thú cưng', 'created_at' => now(),
                ]);
                DB::table('user_pets')->insert(['user_id' => $id, 'pet_id' => $data['pet_id'],
                    'selected' => ! $pet, 'created_at' => now(), 'updated_at' => now()]);
            } elseif ($data['action'] === 'select') {
                abort_unless($target->exists(), 409);
                $query->where('selected', true)->update(['selected' => false]);
                $target->update(['selected' => true, 'visible' => true, 'updated_at' => now()]);
            } else {
                abort_unless($pet && $pet->id === (int) $data['pet_id'], 409);
                $query = $target;
                if ($data['action'] === 'visibility') {
                    $query->update(['visible' => $data['visible'], 'updated_at' => now()]);
                } else {
                    $key = "feed:$id:".$data['token'];
                    if (DB::table('bean_transactions')->where('event_key', $key)->exists()) {
                        return self::state($id);
                    }
                    $amount = (int) $data['amount'];
                    $goal = $pet->level === 1 ? $pet->level_two : $pet->level_two + $pet->level_three;
                    if ($amount > $goal - $pet->fed) {
                        throw ValidationException::withMessages(['amount' => 'Số Đậu vượt quá mức cần cho cấp này.']);
                    }
                    if ($amount > self::balance($id)) {
                        throw ValidationException::withMessages(['amount' => 'Bạn không đủ Đậu.']);
                    }
                    DB::table('bean_transactions')->insert(['user_id' => $id, 'kind' => 'feed', 'amount' => -$amount, 'event_key' => $key, 'created_at' => now()]);
                    $query->increment('fed', $amount, ['updated_at' => now()]);
                }
            }

            return self::state($id);
        });
    }
}
