<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected static function booted(): void
    {
        static::updated(function (self $user) {
            if ($user->wasChanged(['password', 'status'])) {
                \Illuminate\Support\Facades\DB::table('login_devices')->where('user_id', $user->id)->delete();
            }
        });
    }

    protected $hidden = ['password'];

    protected $rememberTokenName = null;

    protected $fillable = [
        'username', 'email', 'password',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'email_verified_at' => 'datetime',
        ];
    }

    public function userRoles(): HasMany
    {
        return $this->hasMany(UserRole::class, 'user_id');
    }

    public function assignedRoles(): HasMany
    {
        return $this->hasMany(UserRole::class, 'assigned_by');
    }

    public function profile(): HasOne
    {
        return $this->hasOne(UserProfile::class, 'user_id');
    }

    public function posts(): HasMany
    {
        return $this->hasMany(Post::class, 'user_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(PostComment::class, 'user_id');
    }

    public function likes(): HasMany
    {
        return $this->hasMany(PostLike::class, 'user_id');
    }

    public function conversationMembers(): HasMany
    {
        return $this->hasMany(ConversationMember::class, 'user_id');
    }

    public function sentMessages(): HasMany
    {
        return $this->hasMany(Message::class, 'sender_id');
    }

    public function createdCompetitions(): HasMany
    {
        return $this->hasMany(Competition::class, 'creator_id');
    }

    public function registrations(): HasMany
    {
        return $this->hasMany(CompetitionRegistration::class, 'user_id');
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(CompetitionSubmission::class, 'user_id');
    }

    public function userMissions(): HasMany
    {
        return $this->hasMany(UserMission::class, 'user_id');
    }

    public function streak(): HasOne
    {
        return $this->hasOne(UserStreak::class, 'user_id');
    }

    public function streakLogs(): HasMany
    {
        return $this->hasMany(StreakLog::class, 'user_id');
    }

    public function userBadges(): HasMany
    {
        return $this->hasMany(UserBadge::class, 'user_id');
    }

    public function points(): HasOne
    {
        return $this->hasOne(UserPoint::class, 'user_id');
    }

    public function pointTransactions(): HasMany
    {
        return $this->hasMany(PointTransaction::class, 'user_id');
    }

    public function performedTransactions(): HasMany
    {
        return $this->hasMany(PointTransaction::class, 'performed_by');
    }

    public function club()
    {
        return $this->hasOneThrough(Club::class, ClubMember::class, 'user_id', 'id', 'id', 'club_id');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_roles')
            ->withPivot('id', 'assigned_by', 'assigned_at');
    }

    public function conversations(): BelongsToMany
    {
        return $this->belongsToMany(Conversation::class, 'conversation_members')
            ->withPivot('id', 'role', 'joined_at', 'last_read_at');
    }

    public function likedPosts(): BelongsToMany
    {
        return $this->belongsToMany(Post::class, 'post_likes')
            ->withPivot('id', 'created_at');
    }

    public function badges(): BelongsToMany
    {
        return $this->belongsToMany(Badge::class, 'user_badges')
            ->withPivot('id', 'earned_at', 'is_displayed');
    }

    public function registeredCompetitions(): BelongsToMany
    {
        return $this->belongsToMany(Competition::class, 'competition_registrations')
            ->withPivot('id', 'registered_at', 'status');
    }
}
