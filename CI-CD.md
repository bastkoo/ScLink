# SchoLink · CI và Docker

Workflow `.github/workflows/ci.yml` chạy khi push, tạo hoặc cập nhật pull request và khi chạy thủ công. Các nhánh kể cả `sclink` chỉ kiểm tra và build. Job publish chỉ có quyền ghi packages khi push tag phiên bản như `v1.0.0`. Nên giới hạn quyền tạo tag v* cho người phát hành bằng GitHub Rulesets và yêu cầu các job backend, frontend, security, images trước khi merge.

## Kiểm thử

- Backend chạy PHP 8.3, PostgreSQL 17 tạm, migrate và seed trước PHPUnit. Dùng múi giờ Asia/Ho_Chi_Minh cho PostgreSQL vì thời gian tham gia CLB được lưu dưới dạng timestamp địa phương. Không dùng database phát triển để chạy bộ test.
- Frontend dùng Node 24. Trong frontend chạy `npm ci`, `npm run lint`, `npm test`, `npm run build`.
- Composer audit kiểm tra lockfile, npm audit chặn mức high trở lên. Dependabot đề xuất cập nhật hằng tuần. Kiểm tra tên file .env không thay thế quét nội dung bí mật.
- Kiểm thử tích hợp trong CI tạo PostgreSQL và hai Redis riêng, chạy migration rồi seed, kiểm tra SPA, API, đăng ký, WebSocket có đăng nhập, nhận job qua Redis và trạng thái tiến trình scheduler. Chỉ chạy ci/smoke.mjs trên stack CI dùng một lần.
- Ảnh Docker được build một lần. Khi phát hành, job chỉ có quyền đọc mã đóng gói các image đã kiểm tra. Job publish dùng GITHUB_TOKEN đẩy ba image sang ghcr.io/bastkoo/sclink-api, ghcr.io/bastkoo/sclink-live và ghcr.io/bastkoo/sclink-web với tag phiên bản và sha-<commit>. Repo cần bật Actions và cho phép ghi Packages. Chưa tự triển khai lên VPS.

## Chạy toàn bộ stack trên máy cá nhân

Stack này độc lập với backend/compose.redis.yaml. Nginx chỉ mở cổng loopback. Dữ liệu cũ trên Windows không được sao chép. Không dùng mật khẩu thật trong file mẫu.

Từ thư mục gốc, chạy một lần trong PowerShell với PHP CLI đã cài. Giữ nguyên khóa và mật khẩu sau khi tạo volume.

```powershell
if (Test-Path .env.stack) { throw 'File .env.stack already exists' }
$key = php -r "echo base64_encode(random_bytes(32));"
$password = php -r "echo bin2hex(random_bytes(32));"
if (!$key -or !$password) { throw 'Missing credentials' }
(Get-Content .env.stack.example) -replace '^STACK_APP_KEY=$',"STACK_APP_KEY=base64:$key" -replace '^STACK_DB_PASSWORD=$',"STACK_DB_PASSWORD=$password" | Set-Content -Encoding ascii .env.stack
docker compose --env-file .env.stack -f compose.stack.yaml build api web live
docker compose --env-file .env.stack -f compose.stack.yaml up -d --no-build
docker compose --env-file .env.stack -f compose.stack.yaml exec -T -u www-data api php artisan db:seed --force
```

Truy cập http://localhost:8180. Nếu cần tải ảnh, đặt STACK_CLOUDINARY_URL trong .env.stack và tạo lại container. Chỉ seed khi khởi tạo cơ sở dữ liệu mới. Dịch vụ migrate kết thúc với mã 0 là bình thường. Mỗi lần khởi động sau chỉ cần lệnh up. Dừng bằng `docker compose --env-file .env.stack -f compose.stack.yaml down` để giữ volume.

Khi đã có bản phát hành, đặt IMAGE_PREFIX=ghcr.io/bastkoo/sclink và IMAGE_TAG bằng tag muốn dùng trong .env.stack. Đăng nhập GHCR nếu package riêng tư, chạy compose pull rồi up --no-build. Sao lưu trước khi đổi phiên bản vì migrate tự chạy khi khởi tạo stack. Chưa cấu hình TLS, backup hoặc rollback tự động.
