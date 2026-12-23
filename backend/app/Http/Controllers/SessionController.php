<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class SessionController extends Controller
{
    public function current(Request $request): JsonResponse
    {
        \App\Services\LikeReward::device();
        if ($request->user() && $request->user()->status !== 'active') {
            return $this->logout($request);
        }

        $user = $request->user();
        $account = $user?->only(['id', 'username']);
        if ($user) {
            $account['rights'] = \App\Services\Access::rights($user);
            $account['birthdayToday'] = $user->profile?->celebratesToday() ?? false;
            $account['avatar'] = $user->profile?->avatar;
            if ($account['birthdayToday']) $account['name'] = $user->profile?->full_name;
        }
        if ($user && $request->boolean('home')) {
            $user->loadMissing(['profile.school:id,name', 'profile.classRoom:id,name', 'points']);
            $account += [
                'name' => $user->profile?->full_name,
                'school' => $user->profile?->school?->name,
                'className' => $user->profile?->classRoom?->name,
                'sch' => $user->points?->sch_points ?? 0,
                'hearts' => \App\Services\SocialActivity::hearts($user->id),
                'stars' => $user->points?->star_points ?? 0,
                'title' => $user->badges()->where('badges.is_active', true)
                    ->orderByPivot('is_displayed', 'desc')->orderByPivot('earned_at', 'desc')
                    ->value('badges.name'),
            ];
        }

        return response()->json([
            'user' => $account,
            'csrf' => csrf_token(),
        ])->header('Cache-Control', 'no-store')
            ->header('X-Activity-Key', $user && $request->hasHeader('X-Live-Session') ? \App\Services\SocialActivity::channel($user->id) : '');
    }

    public function register(Request $request): JsonResponse
    {
        abort_if(Auth::check(), 409);
        $request->merge(['email' => strtolower($request->string('email')->toString())]);
        $data = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:50', 'alpha_dash:ascii', 'unique:users'],
            'email' => ['required', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'confirmed', function ($key, $value, $fail) {
                if (is_string($value) && strlen($value) > 72) {
                    $fail('Mật khẩu vượt quá 72 byte.');
                }
            }],
        ], [
            'username.unique' => 'Tên đăng nhập đã được sử dụng.',
            'username.*' => 'Tên đăng nhập cần 3–50 ký tự gồm chữ không dấu, số, dấu gạch ngang hoặc gạch dưới.',
            'email.unique' => 'Email đã được đăng ký.',
            'email.*' => 'Hãy nhập địa chỉ email hợp lệ.',
            'password.confirmed' => 'Mật khẩu xác nhận chưa khớp.',
            'password.*' => 'Mật khẩu cần từ 8 đến 72 ký tự.',
        ]);

        try {
            $user = User::create($data)->refresh();
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Email hoặc tên đăng nhập đã được sử dụng.']);
        }

        Auth::login($user);
        $request->session()->regenerate();

        return $this->current($request)->setStatusCode(201);
    }

    public function login(Request $request): JsonResponse
    {
        abort_if(Auth::check(), 409);
        $request->merge(['login' => $request->input('login') ?? $request->input('email') ?? $request->input('username')]);
        $data = $request->validate([
            'login' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);
        $login = trim($data['login']);
        unset($data['login']);
        if (str_contains($login, '@')) {
            $data['email'] = strtolower($login);
        } else {
            $data['username'] = $login;
        }
        if (! Auth::attempt($data + ['status' => 'active'])) {
            throw ValidationException::withMessages(['login' => 'Tên đăng nhập, email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.']);
        }
        $request->session()->regenerate();

        \App\Services\Daily::record($request->user()->id,'login');
        return $this->current($request);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->current($request);
    }
}
