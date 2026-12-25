<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class LoginDevices
{
    private const COOKIE = 'scholink_remember';

    public static function issue(Request $request): void
    {
        $user = $request->user();
        $admin = Access::roles($user->id)->intersect(['super_admin', 'admin'])->isNotEmpty();
        $remember = ! $admin && $request->boolean('remember');
        $id = (string) Str::uuid();
        $secret = $remember ? Str::random(64) : null;
        $expires = $admin ? now()->addHours(12) : ($remember ? now()->addDays(180) : now()->addMinutes(config('session.lifetime')));
        $agent = $request->userAgent() ?? '';
        $browser = collect(['Edg/' => 'Edge', 'Firefox/' => 'Firefox', 'Chrome/' => 'Chrome', 'Safari/' => 'Safari'])
            ->first(fn ($name, $key) => str_contains($agent, $key)) ?? 'Trình duyệt';
        $os = collect(['Android', 'iPhone', 'iPad', 'Windows', 'Macintosh', 'Linux'])
            ->first(fn ($name) => str_contains($agent, $name));

        DB::table('login_devices')->insert([
            'id' => $id, 'user_id' => $user->id, 'label' => $browser.($os ? ' · '.$os : ''),
            'token_hash' => $secret ? hash('sha256', $secret) : null,
            'last_seen_at' => now(), 'expires_at' => $expires,
        ]);
        $request->session()->put(['device_id' => $id, 'confirmed_at' => now()->timestamp]);
        if ($secret) {
            Cookie::queue(Cookie::make(self::COOKIE, $secret, 180 * 1440, '/', null,
                app()->isProduction() || config('session.secure') || $request->isSecure(), true, false, 'lax'));
        } else {
            self::forgetCookie();
        }
    }

    public static function forgetCookie(): void
    {
        Cookie::queue(Cookie::forget(self::COOKIE, '/'));
    }

    public static function clear(Request $request): void
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        self::forgetCookie();
    }

    public static function check(Request $request): void
    {
        $session = $request->session();
        $id = $session->get('device_id');
        $secret = $request->cookie(self::COOKIE);
        $guard = Auth::guard('web');
        if (! $id && ! $session->has($guard->getName()) && ! $secret) {
            return;
        }
        $user = $guard->user();
        $query = DB::table('login_devices')->where('expires_at', '>', now());
        if ($user) {
            $device = $id ? $query->where('id', $id)->where('user_id', $user->id)->first() : null;
            if (! $device || $user->status !== 'active') {
                self::clear($request);

                return;
            }
        } else {
            if (! $secret || ! $request->isMethod('GET')) {
                return;
            }
            $device = $query->where('token_hash', hash('sha256', $secret))->first();
            $user = $device ? User::where('status', 'active')->find($device->user_id) : null;
            if (! $user) {
                self::forgetCookie();

                return;
            }
            $guard->login($user);
            $session->forget('confirmed_at');
            $session->put('device_id', $device->id);
        }
        if (now()->subMinutes(15)->gt($device->last_seen_at)) {
            DB::table('login_devices')->where('id', $device->id)->update(['last_seen_at' => now()]);
        }
    }
}
