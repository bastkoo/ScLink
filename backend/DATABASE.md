# SchoLink — triển khai PostgreSQL ScLink

Schema public trống trước triển khai. Không sửa .env, frontend hoặc dữ liệu cũ. Không chạy migrate:fresh. Laravel quản lý bảng migrations ngoài 32 bảng nghiệp vụ. Không thêm cột. Hai reference_id không có đích cố định trong đặc tả nên không gán FK.

## File trong backend

Mỗi dòng ghi bảng, model trong app/Models và migration. Đã sửa User.php và migration users mặc định chưa chạy, các file còn lại trong danh sách này được tạo mới.

| Bảng | Model | Migration |
|---|---|---|
| users | User.php | database/migrations/0001_01_01_000000_create_users_table.php |
| roles | Role.php | database/migrations/0001_01_01_000001_create_roles_table.php |
| user_roles | UserRole.php | database/migrations/0001_01_01_000002_create_user_roles_table.php |
| schools | School.php | database/migrations/0001_01_01_000003_create_schools_table.php |
| classes | ClassRoom.php | database/migrations/0001_01_01_000004_create_classes_table.php |
| user_profiles | UserProfile.php | database/migrations/0001_01_01_000005_create_user_profiles_table.php |
| permissions | Permission.php | database/migrations/0001_01_01_000006_create_permissions_table.php |
| role_permissions | RolePermission.php | database/migrations/0001_01_01_000007_create_role_permissions_table.php |
| posts | Post.php | database/migrations/0001_01_01_000008_create_posts_table.php |
| post_comments | PostComment.php | database/migrations/0001_01_01_000009_create_post_comments_table.php |
| post_likes | PostLike.php | database/migrations/0001_01_01_000010_create_post_likes_table.php |
| post_images | PostImage.php | database/migrations/0001_01_01_000011_create_post_images_table.php |
| conversations | Conversation.php | database/migrations/0001_01_01_000012_create_conversations_table.php |
| conversation_members | ConversationMember.php | database/migrations/0001_01_01_000013_create_conversation_members_table.php |
| messages | Message.php | database/migrations/0001_01_01_000014_create_messages_table.php |
| message_attachments | MessageAttachment.php | database/migrations/0001_01_01_000015_create_message_attachments_table.php |
| competitions | Competition.php | database/migrations/0001_01_01_000016_create_competitions_table.php |
| competition_questions | CompetitionQuestion.php | database/migrations/0001_01_01_000017_create_competition_questions_table.php |
| competition_options | CompetitionOption.php | database/migrations/0001_01_01_000018_create_competition_options_table.php |
| competition_text_answers | CompetitionTextAnswer.php | database/migrations/0001_01_01_000019_create_competition_text_answers_table.php |
| competition_registrations | CompetitionRegistration.php | database/migrations/0001_01_01_000020_create_competition_registrations_table.php |
| competition_submissions | CompetitionSubmission.php | database/migrations/0001_01_01_000021_create_competition_submissions_table.php |
| competition_answers | CompetitionAnswer.php | database/migrations/0001_01_01_000022_create_competition_answers_table.php |
| missions | Mission.php | database/migrations/0001_01_01_000023_create_missions_table.php |
| user_missions | UserMission.php | database/migrations/0001_01_01_000024_create_user_missions_table.php |
| mission_logs | MissionLog.php | database/migrations/0001_01_01_000025_create_mission_logs_table.php |
| user_streaks | UserStreak.php | database/migrations/0001_01_01_000026_create_user_streaks_table.php |
| streak_logs | StreakLog.php | database/migrations/0001_01_01_000027_create_streak_logs_table.php |
| badges | Badge.php | database/migrations/0001_01_01_000028_create_badges_table.php |
| user_badges | UserBadge.php | database/migrations/0001_01_01_000029_create_user_badges_table.php |
| user_points | UserPoint.php | database/migrations/0001_01_01_000030_create_user_points_table.php |
| point_transactions | PointTransaction.php | database/migrations/0001_01_01_000031_create_point_transactions_table.php |

- Thêm database/migrations/0001_01_01_000032_index_post_and_message_creation_times.php sau khi đối chiếu index thực tế.
- Thêm database/seeders/{RoleSeeder,PermissionSeeder,RolePermissionSeeder,BadgeSeeder}.php và sửa database/seeders/DatabaseSeeder.php.
- Sửa database/factories/UserFactory.php cho username và bỏ remember_token. User dùng hashed cast và tắt remember token vì đặc tả không có cột này.
- Di chuyển 0001_01_01_000001_create_cache_table.php và 0001_01_01_000002_create_jobs_table.php từ database/migrations sang database/laravel-defaults. Không tạo bảng phụ cho cache, queue, session hay đặt lại mật khẩu.
- Thêm DATABASE.md (báo cáo này).

## 43 khóa ngoại

| Cột | Tham chiếu | ON DELETE |
|---|---|---|
| user_roles.user_id | users.id | CASCADE |
| user_roles.role_id | roles.id | CASCADE |
| user_roles.assigned_by | users.id | RESTRICT |
| classes.school_id | schools.id | RESTRICT |
| user_profiles.user_id | users.id | CASCADE |
| user_profiles.school_id | schools.id | SET NULL |
| user_profiles.class_id | classes.id | SET NULL |
| role_permissions.role_id | roles.id | CASCADE |
| role_permissions.permission_id | permissions.id | CASCADE |
| posts.user_id | users.id | RESTRICT |
| post_comments.post_id | posts.id | CASCADE |
| post_comments.user_id | users.id | RESTRICT |
| post_comments.parent_id | post_comments.id | SET NULL |
| post_likes.post_id | posts.id | CASCADE |
| post_likes.user_id | users.id | CASCADE |
| post_images.post_id | posts.id | CASCADE |
| conversation_members.conversation_id | conversations.id | CASCADE |
| conversation_members.user_id | users.id | CASCADE |
| messages.conversation_id | conversations.id | RESTRICT |
| messages.sender_id | users.id | RESTRICT |
| messages.reply_to_id | messages.id | SET NULL |
| message_attachments.message_id | messages.id | CASCADE |
| competitions.creator_id | users.id | RESTRICT |
| competition_questions.competition_id | competitions.id | RESTRICT |
| competition_options.question_id | competition_questions.id | CASCADE |
| competition_text_answers.question_id | competition_questions.id | CASCADE |
| competition_registrations.competition_id | competitions.id | RESTRICT |
| competition_registrations.user_id | users.id | RESTRICT |
| competition_submissions.competition_id | competitions.id | RESTRICT |
| competition_submissions.user_id | users.id | RESTRICT |
| competition_answers.submission_id | competition_submissions.id | RESTRICT |
| competition_answers.question_id | competition_questions.id | RESTRICT |
| competition_answers.selected_option_id | competition_options.id | RESTRICT |
| user_missions.user_id | users.id | RESTRICT |
| user_missions.mission_id | missions.id | RESTRICT |
| mission_logs.user_mission_id | user_missions.id | RESTRICT |
| user_streaks.user_id | users.id | RESTRICT |
| streak_logs.user_id | users.id | RESTRICT |
| user_badges.user_id | users.id | RESTRICT |
| user_badges.badge_id | badges.id | RESTRICT |
| user_points.user_id | users.id | RESTRICT |
| point_transactions.user_id | users.id | RESTRICT |
| point_transactions.performed_by | users.id | RESTRICT |

## CHECK trên VARCHAR

- `users.status IN ('active', 'locked', 'banned')`
- `posts.post_type IN ('qa', 'chat', 'confession')`
- `posts.status IN ('published', 'hidden', 'deleted')`
- `conversations.type IN ('private', 'group')`
- `conversation_members.role IN ('member', 'admin')`
- `messages.message_type IN ('text', 'image', 'file')`
- `competitions.status IN ('draft', 'open', 'ongoing', 'finished', 'cancelled')`
- `competition_questions.question_type IN ('text', 'choice')`
- `competition_text_answers.match_mode IN ('exact', 'normalized')`
- `competition_registrations.status IN ('registered', 'cancelled', 'completed')`
- `competition_submissions.status IN ('in_progress', 'submitted', 'graded', 'expired')`
- `missions.mission_type IN ('daily', 'weekly', 'special')`
- `missions.action_type IN ('login', 'create_post', 'create_qa', 'create_comment', 'like_post', 'complete_competition', 'daily_checkin')`
- `user_missions.status IN ('in_progress', 'completed', 'expired', 'claimed')`
- `mission_logs.action_type IN ('login', 'create_post', 'create_qa', 'create_comment', 'like_post', 'complete_competition', 'daily_checkin')`
- `badges.badge_type IN ('streak', 'mission', 'competition', 'special')`
- `point_transactions.point_type IN ('sch', 'star')`
- `point_transactions.transaction_type IN ('grant', 'reward', 'deduct', 'refund')`

Điểm và số lượng không âm. amount là độ lớn, transaction_type cho biết loại giao dịch. Thời gian kết thúc sau thời gian bắt đầu. period_end có thể trùng period_start cho nhiệm vụ ngày.

## Phân quyền seed

Phân bổ đề xuất cho các vai trò chưa có ma trận cụ thể. Seeder không gán vai trò cho bất kỳ tài khoản nào và giữ nguyên quyền đã cấp khi chạy lại.

- student — không có quyền trong danh sách
- moderator — posts.moderate
- competition_creator — competition.create, competition.manage
- sch_manager — points.sch.grant
- admin — competition.manage, posts.moderate, users.lock
- super_admin — competition.create, competition.manage, points.sch.grant, posts.moderate, users.lock

## Lệnh và kết quả tại backend

- `php artisan db:check` kết nối ScLink. Truy vấn pg_tables trước triển khai trả về 0 bảng.
- `php artisan migrate` tạo 32 bảng. Sau kiểm tra, chạy lại để bổ sung hai index created_at rồi chạy lần cuối và nhận Nothing to migrate. `php artisan migrate:status` xác nhận migration đã chạy.
- `php artisan db:seed` hai lần. Có 6 roles, 5 permissions, 12 role_permissions, 5 badges và 0 users. Huy hiệu streak ở 1, 7, 30, 100 ngày. Nhà vô địch thuộc competition, condition_value để null do chưa có ngưỡng.
- Truy vấn pg_constraint, pg_indexes, information_schema.columns qua PHP CLI và Laravel. 228 cột, 32 PK BIGINT tự tăng, 43 FK, 15 UNIQUE, 40 CHECK. 85 index khác nhau gồm 32 PK, 15 UNIQUE và 38 index thường. UNIQUE ghép bao phủ truy vấn theo cột đầu.
- Thử riêng bằng PHP CLI trong schema tạm với SET LOCAL search_path và giao dịch hoàn tác. Chạy up, tạo dữ liệu 32 model, đọc 98 quan hệ, xác thực mật khẩu băm, thử 40 giá trị vi phạm CHECK, xác nhận RESTRICT chặn xóa user có bài viết. Chạy down theo thứ tự ngược trong schema tạm thành công. Không lưu dữ liệu kiểm thử.
- `php artisan test` đạt 4/4 bài kiểm thử sẵn có, 8 assertions. Kiểm tra schema tạm là lần kiểm tra độc lập, không nằm trong 4 bài này.
