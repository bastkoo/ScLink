<?php

namespace App\Http\Controllers;

use App\Services\CupArena;
use Illuminate\Http\Request;

class CupController extends Controller
{
    public function show(Request $request, int $id)
    {
        return response()->json(CupArena::state($id,$request->user()?->id))->header('Cache-Control','private, no-store');
    }

    public function play(Request $request, int $id)
    {
        $input = $request->validate([
            'action'=>'required|in:join,answer',
            'question_id'=>'required_if:action,answer|integer',
            'value'=>'required_if:action,answer|string|max:4000',
        ]);
        return CupArena::state($id,$request->user()->id,$input);
    }
}
