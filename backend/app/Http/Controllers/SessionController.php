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
        if ($request->user() && $request->user()->status !== 'active') {
            return $this->logout($request);
        }

        return response()->json([
            'user' => $request->user()?->only(['id', 'username']),
            'csrf' => csrf_token(),
        ])->header('Cache-Control', 'no-store');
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
        $data = $request->validate([
            'email' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);
        $data['email'] = strtolower($data['email']);
        if (! Auth::attempt($data + ['status' => 'active'])) {
            throw ValidationException::withMessages(['email' => 'Email hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.']);
        }
        $request->session()->regenerate();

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
