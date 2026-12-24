<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class BrowserCache
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        if (! $request->is('api/*')) {
            return $response;
        }

        $cacheable = $request->isMethodCacheable()
            && ($response->isSuccessful() || $response->getStatusCode() === 304)
            && $request->is('api/v1/curriculum', 'api/v1/media/*');

        if (! $cacheable) {
            $response->headers->set('Cache-Control', 'private, no-store');
        }

        return $response;
    }
}
