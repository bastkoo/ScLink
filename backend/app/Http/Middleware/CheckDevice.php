<?php

namespace App\Http\Middleware;

use App\Services\LoginDevices;
use Closure;
use Illuminate\Http\Request;

final class CheckDevice
{
    public function handle(Request $request, Closure $next)
    {
        if ($request->is('api/v1/*') && ! $request->is('api/v1/media/*', 'api/v1/curriculum')) {
            LoginDevices::check($request);
            if ($request->session()->has('device_id') && ! $request->isMethodSafe()
                && $request->is('api/v1/admin/accounts/*', 'api/v1/admin/roles', 'api/v1/auth/devices/*')
                && $request->session()->get('confirmed_at', 0) <= now()->timestamp - 900) {
                return response()->json(['message' => 'Vui lòng xác nhận lại mật khẩu.'], 423);
            }
        }

        return $next($request);
    }
}
