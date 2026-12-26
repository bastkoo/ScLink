<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\LoginDevices;
use Illuminate\Support\Facades\DB;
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
            'full_name' => 'required|string|max:100',
            'birthday' => 'required|date_format:Y-m-d|before_or_equal:'.now('Asia/Ho_Chi_Minh')->toDateString(),
            'username' => ['required', 'string', 'min:3', 'max:50', 'alpha_dash:ascii', 'unique:users'],
            'email' => ['required', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'confirmed', function ($key, $value, $fail) {
                if (is_string($value) && strlen($value) > 72) {
                    $fail('Mật khẩu vượt quá 72 byte.');
                }
            }],
        ], [
            'full_name.*' => 'Vui lòng nhập họ và tên, tối đa 100 ký tự.',
            'birthday.*' => 'Vui lòng nhập ngày sinh hợp lệ, không sau hôm nay.',
            'username.unique' => 'Tên đăng nhập đã được sử dụng.',
            'username.*' => 'Tên đăng nhập cần 3–50 ký tự gồm chữ không dấu, số, dấu gạch ngang hoặc gạch dưới.',
            'email.unique' => 'Email đã được đăng ký.',
            'email.*' => 'Hãy nhập địa chỉ email hợp lệ.',
            'password.confirmed' => 'Mật khẩu xác nhận chưa khớp.',
            'password.*' => 'Mật khẩu cần từ 8 đến 72 ký tự.',
        ]);

        try {
            $user = DB::transaction(function () use ($data) {
                $user = User::create(collect($data)->only(['username', 'email', 'password'])->all())->refresh();
                $user->profile()->create([
                    'full_name' => $data['full_name'],
                    'birthday' => $data['birthday'],
                ]);

                return $user;
            });
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'Email hoặc tên đăng nhập đã được sử dụng.']);
        }

        Auth::login($user);
        $request->session()->regenerate();
        LoginDevices::issue($request);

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
        LoginDevices::issue($request);

        \App\Services\Daily::record($request->user()->id,'login');
        return $this->current($request);
    }

    public function devices(Request $request): JsonResponse
    {
        $devices = DB::table('login_devices')->where('user_id', $request->user()->id)
            ->where('expires_at', '>', now())->orderByDesc('last_seen_at')
            ->get(['id', 'label', 'last_seen_at', 'expires_at'])
            ->map(fn ($row) => [
                'id' => $row->id, 'label' => $row->label,
                'current' => $row->id === $request->session()->get('device_id'),
                'seen' => \Illuminate\Support\Carbon::parse($row->last_seen_at)->toIso8601String(),
                'expires' => \Illuminate\Support\Carbon::parse($row->expires_at)->toIso8601String(),
            ]);

        return response()->json(['devices' => $devices]);
    }

    public function confirm(Request $request): JsonResponse
    {
        $request->validate(['current_password' => 'required|string|current_password'], [
            'current_password.*' => 'Mật khẩu chưa đúng.',
        ]);
        $request->session()->put('confirmed_at', now()->timestamp);

        return response()->json(['ok' => true]);
    }

    public function revoke(Request $request, string $id): JsonResponse
    {
        $devices = DB::table('login_devices')->where('user_id', $request->user()->id);
        if ($id === 'all') {
            $devices->delete();
            LoginDevices::clear($request);
        } else {
            abort_unless(\Illuminate\Support\Str::isUuid($id), 404);
            abort_unless($devices->where('id', $id)->delete(), 404);
            if ($id === $request->session()->get('device_id')) {
                LoginDevices::clear($request);
            }
        }

        return response()->json(['ok' => true]);
    }

    public function logout(Request $request): JsonResponse
    {
        DB::table('login_devices')->where('user_id', $request->user()?->id)
            ->where('id', $request->session()->get('device_id'))->delete();
        LoginDevices::clear($request);

        return $this->current($request);
    }
}
