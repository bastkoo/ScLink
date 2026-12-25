<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class Access
{
    public static function roles(int $id)
    {
        return DB::table('roles as r')->join('user_roles as ur', 'ur.role_id', '=', 'r.id')->where('ur.user_id', $id)->pluck('r.name');
    }

    public static function displayRole(iterable $names): ?string
    {
        $roles = collect($names)->map(fn ($name) => mb_strtolower(trim($name)));
        foreach ([
            'Admin' => ['admin', 'super_admin'],
            'Manager' => ['manager', 'sch_manager'],
            'CTV' => ['ctv', 'collaborator', 'cộng tác viên', 'moderator'],
        ] as $label => $aliases) {
            if ($roles->intersect($aliases)->isNotEmpty()) {
                return $label;
            }
        }

        return null;
    }

    public static function rights(?User $user): array
    {
        if (! $user || $user->status !== 'active') {
            return [];
        }
        $roles = self::roles($user->id);
        if ($roles->intersect(['super_admin', 'admin'])->isNotEmpty()) {
            return ['appearance.manage', 'posts.moderate', 'clubs.manage', 'clubs.settings', 'clubs.gift', 'users.lock', 'roles.manage', 'announcements.publish', 'missions.manage', 'competition.create', 'competition.manage', 'pets.manage', 'confessions.publish'];
        }

        $rights = DB::table('user_roles as ur')->join('role_permissions as rp', 'rp.role_id', '=', 'ur.role_id')
            ->join('permissions as p', 'p.id', '=', 'rp.permission_id')->where('ur.user_id', $user->id)
            ->whereIn('p.name', ['posts.moderate', 'clubs.manage', 'clubs.settings', 'clubs.gift', 'users.lock', 'announcements.publish', 'missions.manage', 'competition.create', 'competition.manage'])
            ->distinct()->pluck('p.name')->all();
        if (self::displayRole($roles) && !in_array('posts.moderate', $rights, true)) {
            $rights[] = 'posts.moderate';
        }
        return $rights;
    }

    public static function moderatesPosts(User $user): bool
    {
        if ($user->status !== 'active') {
            return false;
        }
        if (self::displayRole(self::roles($user->id))) {
            return true;
        }

        return DB::table('user_roles as ur')->join('role_permissions as rp', 'rp.role_id', '=', 'ur.role_id')
            ->join('permissions as p', 'p.id', '=', 'rp.permission_id')
            ->where('ur.user_id', $user->id)->where('p.name', 'posts.moderate')->exists();
    }

    public static function check(string $permission): void
    {
        abort_unless(in_array($permission, self::rights(request()->user()), true), 403);
    }
}
