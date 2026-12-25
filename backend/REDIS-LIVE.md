# Giai đoạn 5 trên máy phát triển

Mở Docker Desktop → Containers → scholink → Start. Ba dịch vụ redis, jobs và worker chạy cùng nhóm. Không cần chạy Worker trên Windows. PostgreSQL vẫn chạy trên Windows, Laravel và Vite vẫn khởi động như trước.

Lần đầu cài trên máy mới, chuẩn bị backend/.env và backend/vendor như khi chạy Laravel trên Windows. Trong thư mục backend chạy

```powershell
docker compose -f compose.redis.yaml up -d --build --wait
```

Worker dùng mã nguồn chỉ đọc, dùng chung storage với Laravel và kết nối PostgreSQL qua host.docker.internal. Sau khi sửa mã tác vụ hoặc .env, chọn Restart riêng worker trong Docker Desktop. Khi đổi Dockerfile hoặc cấu hình Compose, chạy lại lệnh build ở trên. Script start-worker.ps1 hiện chỉ khởi động nhóm dịch vụ Docker.

Xem Logs của worker để kiểm tra kết quả. Khi cần chẩn đoán có thể chạy

```powershell
php artisan queue:monitor redis:scholink-warm
php artisan queue:failed
```

Redis cổng 6381 lưu cache và trạng thái trực tuyến. Cổng 6382 dành cho tác vụ nền, bật AOF và không loại bỏ khóa khi đầy. Xem cấu hình Laravel trong .env.example. Nếu thay đổi Redis cache, đồng bộ SCHOLINK_REDIS_HOST, SCHOLINK_REDIS_PORT, SCHOLINK_REDIS_PASSWORD và SCHOLINK_REDIS_PREFIX trong môi trường tiến trình Vite. Cầu nối dùng DB 1. Chạy lại Vite sau khi đổi cấu hình.

Trong frontend chạy `node check-live.mjs` để kiểm tra với Laravel local và Redis thật. Kiểm thử dùng ID giả, không sửa tài khoản. WebSocket chỉ báo có thay đổi. API vẫn kiểm tra quyền, ghép phòng và tính điểm trong PostgreSQL. Trạng thái trực tuyến hết hạn sau 55 giây kể từ lần gia hạn cuối. Khi mất kết nối thời gian thực, Đấu trường tự tăng tần suất gọi API.
