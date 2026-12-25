# SchoLink trên Render

Blueprint render.yaml chỉ tạo frontend Node.js phục vụ React, API proxy và WebSocket. Chọn cùng vùng với backend và Redis khi dùng mạng nội bộ. Dùng URL frontend để đăng nhập. Không đưa bí mật vào VITE_* hoặc Git.

## Frontend

- SCHOLINK_API_ORIGIN là địa chỉ HTTPS của backend hiện có, không thêm /api, ví dụ https://ten-backend.onrender.com.
- SCHOLINK_REDIS_URL là URL Redis TCP hoặc TLS dùng chung với Laravel, gồm cả số database nếu có. Không dùng REST URL. Dùng rediss:// nếu nhà cung cấp yêu cầu TLS.
- SCHOLINK_REDIS_PREFIX phải trùng REDIS_PREFIX của backend.

## Backend hiện có

Giữ APP_KEY, URL Neon, Cloudinary và thông tin xác thực hiện có. Kiểm tra DB_CONNECTION=pgsql. Dùng DB_URL hoặc DATABASE_URL cho Neon. Nếu cả hai cùng tồn tại, DB_URL được ưu tiên. Giữ tham số sslmode của Neon. Cấu hình đề xuất khi chỉ có một Redis, dùng database 0 và chưa có worker riêng

```dotenv
APP_ENV=production
APP_DEBUG=false
LOG_CHANNEL=stderr
DB_SSLMODE=require
DB_TIMEZONE=Asia/Ho_Chi_Minh
REDIS_CLIENT=predis
REDIS_DB=0
REDIS_CACHE_DB=0
REDIS_PREFIX=scholink:render:
CACHE_STORE=failover
CACHE_PREFIX=cache:
SESSION_DRIVER=redis
SESSION_CONNECTION=default
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
QUEUE_CONNECTION=sync
WARM_COMMUNITY=false
```

Đặt REDIS_URL bằng cùng URL Redis của frontend. Không đặt SESSION_DOMAIN nếu dùng tên miền onrender.com riêng biệt. Đổi nơi lưu session có thể yêu cầu đăng nhập lại. Xác minh nhà cung cấp hỗ trợ Redis Pub/Sub. Khi có worker riêng, dùng REDIS_JOBS_URL và hàng đợi scholink-warm. Scheduler vẫn cần chạy riêng cho các tác vụ định kỳ.

Kiểm tra /healthz (Node), /api/v1/health (PostgreSQL), /api/v1/auth/session, đăng nhập, tin nhắn và trạng thái online bằng hai tài khoản. Kiểm tra trạng thái migration Neon trước khi chạy bất kỳ migration hay seed nào.
