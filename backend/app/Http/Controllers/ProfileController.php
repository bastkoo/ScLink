<?php

namespace App\Http\Controllers;

use App\Services\ReadCache;

use App\Models\User;
use App\Services\CompetitionAwards;
use App\Services\FeedImages;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class ProfileController extends Controller
{
    private function profileBadges(User $user)
    {
        return $user->badges()
            ->leftJoin('competition_medals as medal', 'medal.badge_id', '=', 'badges.id')
            ->leftJoin('competitions as contest', 'contest.id', '=', 'medal.competition_id')
            ->orderByPivot('earned_at', 'desc')
            ->get(['badges.id', 'badges.image_url', 'badges.name', 'medal.medal', 'medal.competition_id', 'contest.title as competition_title'])
            ->map(fn ($badge) => [
                'id' => $badge->id, 'image' => $badge->image_url, 'name' => $badge->name,
                'earned' => $badge->pivot->earned_at, 'medal' => $badge->medal,
                'competition_id' => $badge->competition_id, 'competition_title' => $badge->competition_title,
            ]);
    }

    private function statistics(User $user, bool $public): array
    {
        $key = 'stats:'.$user->id.':'.(int) $public;
        return ReadCache::get('statistics', $key, 300, fn () => [
            'activity' => \App\Services\SocialActivity::days($user->id),
            'questions' => $user->posts()->where('status', 'published')->where('post_type', 'qa')
                ->when($public, fn ($q) => $q->where('is_anonymous', false))->count(),
            'answers' => $user->comments()->whereNull('parent_id')
                ->whereHas('post', fn ($q) => $q->where('status', 'published')->where('post_type', 'qa'))->count(),
            'club_years' => DB::table('club_rewards')->where(['user_id' => $user->id, 'place' => 1])->orderByDesc('season')->pluck('season'),
            'badges' => $this->profileBadges($user),
        ]);
    }

    public function show(Request $request)
    {
        $user = $request->user()->load(['profile.school', 'profile.classRoom', 'streak']);
        $profile = $user->profile;

        CompetitionAwards::distribute(participant: $user->id);
        $user->load('points');

        return response()->json([
            'friends' => FriendController::summary($user->id, $request->user()?->id),
            'pet' => \App\Services\PetCare::publicPet($user->id),
            'birthdayToday' => $user->profile?->celebratesToday() ?? false,
            'username' => $user->username,
            'club' => $user->club?->only(['id','name','logo','description']),
            'role_label' => \App\Services\Access::displayRole($user->roles->pluck('name')),
            'email' => $user->email,
            'birthday_locked_until' => $profile?->birthdayLockedUntil($user),
            'profile' => $profile ? $profile->only(['full_name', 'avatar', 'cover_image', 'bio', 'gender', 'school_id', 'class_id']) + ['birthday' => $profile->birthday?->toDateString()] : null,
            'school' => $profile?->school?->name,
            'class_name' => $profile?->classRoom?->name,
            'title' => $user->badges()->where('badges.is_active', true)
                ->orderByPivot('is_displayed', 'desc')->orderByPivot('earned_at', 'desc')->value('badges.name'),
            'streak' => \App\Services\Daily::streak($user->streak),
            'longest' => $user->streak?->longest_streak ?? 0,
            'sch' => $user->points?->sch_points ?? 0,
            'hearts' => \App\Services\SocialActivity::hearts($user->id),
            ...$this->statistics($user, false),
            'stars' => $user->points?->star_points ?? 0,
            'cups' => \App\Services\CupArena::shelf($user->id),
            'schools' => $request->boolean('edit') ? ReadCache::get('school', 'schools', 86400, fn () => DB::table('schools')->orderBy('name')->get(['id', 'name'])) : [],
            'classes' => $request->boolean('edit') ? ReadCache::get('school', 'classes', 86400, fn () => DB::table('classes')->orderBy('name')->get(['id', 'school_id', 'name'])) : [],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function publicProfile(Request $request, int $id)
    {
        $user = User::with(['profile', 'streak'])->where('status', 'active')->findOrFail($id);

        CompetitionAwards::distribute(participant: $user->id);
        $user->load('points');

        return response()->json([
            'friends' => FriendController::summary($user->id, $request->user()?->id),
            'pet' => \App\Services\PetCare::publicPet($user->id),
            'birthdayToday' => $user->profile?->celebratesToday() ?? false,
            'username' => $user->username,
            'club' => $user->club?->only(['id','name','logo','description']),
            'role_label' => \App\Services\Access::displayRole($user->roles->pluck('name')),
            'sch' => $user->points?->sch_points ?? 0,
            'hearts' => \App\Services\SocialActivity::hearts($user->id),
            ...$this->statistics($user, true),
            'stars' => $user->points?->star_points ?? 0,
            'self' => $request->user()?->id === $id,
            'profile' => $user->profile?->only(['full_name', 'avatar', 'cover_image', 'bio']),
            'title' => $user->badges()->where('badges.is_active', true)
                ->orderByPivot('is_displayed', 'desc')->orderByPivot('earned_at', 'desc')->value('badges.name'),
            'streak' => \App\Services\Daily::streak($user->streak),
            'longest' => $user->streak?->longest_streak ?? 0,
            'cups' => \App\Services\CupArena::shelf($user->id),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, FeedImages $cloud)
    {
        $user = $request->user();
        if ($request->has('email') && is_string($request->email)) {
            $request->merge(['email' => strtolower($request->email)]);
        }
        $image = 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048|dimensions:max_width=6000,max_height=6000';
        $data = $request->validate([
            'username' => ['sometimes', 'required', 'string', Rule::in([$user->username])],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users')->ignore($user)],
            'password' => 'nullable|string|min:8|max:72|confirmed',
            'full_name' => 'required|string|max:100',
            'bio' => 'nullable|string|max:1000',
            'gender' => 'nullable|string|in:Nam,Nữ',
            'birthday' => 'nullable|date_format:Y-m-d|before_or_equal:'.now('Asia/Ho_Chi_Minh')->toDateString(),
            'school_id' => 'nullable|integer|exists:schools,id',
            'class_id' => ['nullable', 'integer', Rule::exists('classes', 'id')->where('school_id', $request->integer('school_id'))],
            'avatar' => $image,
            'cover_image' => $image,
        ], [
            'username.*' => 'Không thể thay đổi tên đăng nhập sau khi đăng ký.',
            'email.*' => 'Email chưa hợp lệ hoặc đã được dùng.',
            'avatar.*' => 'Ảnh đại diện phải là JPG, PNG hoặc WebP tối đa 2 MB.',
            'cover_image.*' => 'Ảnh bìa phải là JPG, PNG hoặc WebP tối đa 2 MB.',
            'gender.*' => 'Vui lòng chọn Nam hoặc Nữ.',
            'birthday.*' => 'Hãy chọn ngày sinh hợp lệ.',
            'class_id.*' => 'Hãy chọn lớp thuộc trường đã chọn.',
            'password.*' => 'Kiểm tra mật khẩu mới và xác nhận mật khẩu (8–72 ký tự).',
        ]);

        if (($data['email'] ?? $user->email) !== $user->email || ! empty($data['password'])) {
            $request->validate(['current_password' => 'required|string|current_password'], [
                'current_password.*' => 'Nhập đúng mật khẩu hiện tại để đổi thông tin đăng nhập.',
            ]);
        }
        if (strlen($data['password'] ?? '') > 72) {
            throw ValidationException::withMessages(['password' => 'Mật khẩu vượt quá 72 byte.']);
        }

        $new = [];
        try {
            foreach (['avatar', 'cover_image'] as $field) {
                if ($request->hasFile($field)) {
                    $new[$field] = $cloud->upload($request->file($field)->getRealPath());
                }
            }
            DB::transaction(function () use ($user, $data, $new) {
                $account = User::lockForUpdate()->findOrFail($user->id);
                $account->fill(array_filter(array_intersect_key($data, array_flip(['email', 'password'])),
                    fn ($value) => $value !== null && $value !== ''));
                if ($account->isDirty('email')) {
                    $account->email_verified_at = null;
                }
                $account->save();
                $profile = $account->profile()->firstOrNew();
                if (array_key_exists('birthday', $data) && $data['birthday'] !== $profile->birthday?->toDateString()) {
                    if ($until = $profile->birthdayLockedUntil($account)) {
                        throw ValidationException::withMessages([
                            'birthday' => 'Bạn có thể đổi ngày sinh từ '.implode('/', array_reverse(explode('-', $until))).'.',
                        ]);
                    }
                    if (! $data['birthday']) {
                        throw ValidationException::withMessages(['birthday' => 'Không thể xóa ngày sinh đã lưu.']);
                    }
                    $profile->birthday_changed_on = now('Asia/Ho_Chi_Minh')->toDateString();
                }
                $profile->fill($new + array_intersect_key($data,
                    array_flip(['full_name', 'bio', 'gender', 'birthday', 'school_id', 'class_id'])))->save();
            });
        } catch (Throwable $e) {
            foreach ($new as $url) {
                $cloud->discard($url);
            }
            throw $e;
        }
        if (! empty($data['password'])) {
            \App\Services\LoginDevices::clear($request);
        } else {
            $request->session()->regenerate();
        }

        return response()->json(['saved' => true]);
    }
}
