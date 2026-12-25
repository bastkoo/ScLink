<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->web(append: [\App\Http\Middleware\CheckDevice::class]);
        $middleware->append(\App\Http\Middleware\BrowserCache::class);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->report(function (\Throwable $e) {
            if (! app()->bound('request') || ! request()->is('api/v1/*')) {
                return;
            }

            $request = request();
            $id = bin2hex(random_bytes(6));
            $request->attributes->set('api_error_id', $id);
            $frame = collect($e->getTrace())->first(fn ($item) =>
                isset($item['file']) && str_starts_with($item['file'], app_path().DIRECTORY_SEPARATOR)
            );
            // Never log exception messages, SQL bindings, cookies or request payloads.
            error_log(json_encode([
                'event' => 'api_error',
                'request_id' => $id,
                'method' => $request->method(),
                'route' => $request->route()?->uri(),
                'exception' => get_class($e),
                'sqlstate' => $e instanceof \PDOException ? ($e->errorInfo[0] ?? null) : null,
                'source' => basename($e->getFile()).':'.$e->getLine(),
                'caller' => $frame ? basename($frame['file']).':'.$frame['line'] : null,
            ]));

            return false;
        });

        $exceptions->respond(function ($response) {
            if (request()->is('api/v1/*') && $response->getStatusCode() >= 500
                && ($id = request()->attributes->get('api_error_id'))) {
                $response->headers->set('X-Request-Id', $id);
            }

            return $response;
        });
    })->create();
