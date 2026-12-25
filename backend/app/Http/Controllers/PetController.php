<?php

namespace App\Http\Controllers;

use App\Services\Access;
use App\Services\PetCare;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PetController extends Controller
{
    public function show(Request $request)
    {
        return response()->json(PetCare::state($request->user()->id))->header('Cache-Control', 'private, no-store');
    }

    public function care(Request $request)
    {
        $data = $request->validate([
            'action' => 'required|in:adopt,select,feed,visibility',
            'pet_id' => 'required|integer|exists:pets,id',
            'amount' => 'required_if:action,feed|integer|min:1|max:1000000',
            'token' => 'required_if:action,feed|uuid',
            'visible' => 'required_if:action,visibility|boolean',
        ]);

        return PetCare::perform($request->user()->id, $data);
    }

    public function configure(Request $request)
    {
        Access::check('pets.manage');
        $request->validate(['id' => 'sometimes|integer|exists:pets,id']);
        $id = $request->integer('id');
        $values = $request->validate([
            'name' => ['required', 'string', 'max:60', Rule::unique('pets', 'name')->ignore($id)],
            'species' => 'required|in:cat,dog,hamster,capybara,sparrow,owl,monkey',
            'level_two' => 'required|integer|min:1|max:1000000',
            'level_three' => 'required|integer|min:1|max:1000000',
        ], ['name.unique' => 'Tên thú cưng này đã có trong danh sách.']);
        $values['updated_at'] = now();
        if ($id) {
            DB::table('pets')->where('id', $id)->update($values);
        } else {
            DB::table('pets')->insert($values + ['created_at' => now()]);
        }

        return ['ok' => true];
    }
}
