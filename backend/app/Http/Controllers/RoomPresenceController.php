<?php

namespace App\Http\Controllers;

use App\Services\RoomPresence;
use Illuminate\Http\Request;

class RoomPresenceController extends Controller
{
    public function __invoke(Request $request,string $kind,int $id)
    {
        $data=$request->validate(['tab'=>'required|uuid','leave'=>'required|boolean']);
        $active=RoomPresence::sync($kind,$id,$request->user()->id,$data['tab'],$data['leave']);
        return response()->json(['active'=>$active])->header('Cache-Control','no-store');
    }
}
