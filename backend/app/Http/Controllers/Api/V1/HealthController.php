<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use PDOException;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        try {
            DB::selectOne('select 1');
        } catch (PDOException) {
            return response()->json(['database' => 'unavailable'], 503);
        }

        return response()->json(['database' => 'ok']);
    }
}
