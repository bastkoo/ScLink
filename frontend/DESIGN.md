# SchoLink · Hệ thống giao diện

## Brand Identity

Mạng xã hội học sinh, trẻ trung và dễ đọc trên điện thoại. Gợi trang vở qua lề thẳng, đường kẻ mảnh và một gạch xanh ngắn dưới mục hiện hành. Ưu tiên nội dung do học sinh viết. Dùng động từ cụ thể như “Đặt câu hỏi”, “Gửi bài”, “Thử lại”. Tránh thông báo gây áp lực khi mất streak.

## Color Palette

| Token | Màu | Dùng cho |
| --- | --- | --- |
| surface | #FFFFFF | vùng đọc, menu |
| canvas | #F5F5F5 | nền ứng dụng |
| divider | #E5E7EB | kẻ phân cách trang trí |
| muted | #6B7280 | chú thích trên trắng, viền trường nhập |
| ink | #171717 | nội dung chính |
| subtle | #4B5563 | chú thích trên nền xám |
| accent | #08685E | nút chính với chữ trắng, liên kết gạch chân, focus |
| accent-hover | #05534A | rê chuột hoặc nhấn |
| danger | #B42318 | lỗi và thao tác nguy hiểm |
| success | #166534 | xác nhận thành công |
| star | #854D0E | số Sao trên trắng |

Dùng màu nhấn tiết chế. Sch và Sao có tên đơn vị riêng. Tránh gradient tím, không dùng màu để truyền đạt trạng thái một mình.

## Typography

Ưu tiên Be Vietnam Pro nếu đã có bản cục bộ, dự phòng Segoe UI và sans-serif. Không tự tải font ngoài. Cỡ chữ và chiều cao dòng theo px, triển khai bằng rem với gốc mặc định 16.

| Vai trò | Mobile | Desktop | Độ đậm |
| --- | --- | --- | --- |
| Tên trang | 24/32 | 30/40 | 700 |
| Tiêu đề nhóm | 20/28 | 22/30 | 600 |
| Nội dung và input | 16/24 | 16/26 | 400 |
| Nút, nhãn | 15/22 | 15/22 | 600 |
| Thời điểm và chú thích | 14/20 | 14/20 | 400 |

Giới hạn dòng đọc khoảng 68ch. Cho URL dài xuống dòng, giữ dấu tiếng Việt và dùng tabular-nums cho thời gian, điểm và xếp hạng.

## Spacing

Thang 4, 8, 12, 16, 20, 24, 32, 48 px. Nhãn cách trường 8, nội dung bài cách nhau 12, lề mobile 16, vùng lớn 24–32. Khi các bài nằm chung bề mặt, dùng đường phân cách thay cho card lồng nhau.

## Border Radius

6 px cho nút và input, 10 px cho ảnh, 14 px cho dialog. Chỉ dùng hình tròn cho avatar hay dấu trạng thái phù hợp. Danh sách giữ cạnh thẳng.

## Shadow

Không bóng trên bài viết. Menu và dialog nổi dùng 0 8px 24px rgb(23 23 23 / 12%) cùng viền mảnh. Đảm bảo phân biệt lớp ngay cả khi tắt bóng.

## Button System

Button hỗ trợ primary, secondary, ghost, danger và kích thước thường hoặc gọn. Một nút chính mỗi vùng quyết định. Chiều cao 44 px, đệm ngang 16 px. Secondary có viền rõ, ghost dùng cho hành động phụ. Hover đổi nền, active đậm hơn, focus-visible có viền ngoài. Khi pending, giữ chiều rộng, đổi nhãn “Đang gửi…”, chặn gửi lặp và báo aria-busy. Giải thích nguyên nhân disabled. Dùng link cho điều hướng.

## Input System

Field nối label, mô tả và lỗi bằng id ổn định. Dùng input, textarea, select, fieldset và legend đúng ngữ nghĩa. Chiều cao tối thiểu 44 px, đệm 12 px. Placeholder chỉ minh họa. Kiểm tra sau khi rời trường hoặc gửi, giải thích cách sửa, gắn aria-invalid và aria-describedby. Đưa focus đến lỗi đầu tiên khi gửi thất bại. Giữ bản nháp khi lỗi mạng. Enter xuống dòng trong trình soạn nhiều dòng.

## Icon Guidelines

Một họ SVG nét 1.75–2 px, khung 20 hoặc 24 px, vùng chạm 44 px. Icon trang trí dùng aria-hidden. Nút chỉ có icon cần tên truy cập tiếng Việt. Không dùng emoji thay icon chức năng.

## Component Guidelines

| Nhóm | Thành phần và hợp đồng |
| --- | --- |
| Khung | AppShell quản lý landmark, điều hướng, vùng nội dung và safe area. PageHeader nhận tiêu đề và hành động tùy chọn. |
| Cơ sở | Button, IconButton, Field, Avatar, Dialog dùng chung token và quy tắc focus. Dialog trả focus cho phần tử mở. |
| Cộng đồng | Composer giữ bản nháp theo ngữ cảnh. PostItem nhận dữ liệu công khai đã lọc. ReactionButton dùng aria-pressed và hoàn tác khi lỗi. |
| Trò chơi | Progress hiển thị giá trị và mục tiêu. PointAmount bắt buộc đơn vị Sch hoặc Sao. AnswerGroup tách lựa chọn và văn bản. |
| Phản hồi | StatusRegion thông báo thay đổi nhẹ nhàng. EmptyState nhận lời giải thích và hành động. ErrorState cho thử lại tại chỗ. |

Đặt thành phần dùng chung ở frontend/src/components khi phát sinh nhu cầu tái sử dụng. Giữ UI riêng trong src/features/<tính năng>. Tách truy vấn khỏi phần hiển thị. Không lưu token, bài ẩn danh hoặc nội dung chat vào log. Chỉ đưa dữ liệu cần hiển thị vào props.

Loading giữ chỗ ổn định. Empty giải thích vì sao chưa có dữ liệu. Error giữ nội dung trước đó và cho thử lại. Success xác nhận ngay cạnh thao tác. Phân biệt thiếu quyền với danh sách trống.

## Responsive Breakpoints

- Dưới 640 px dùng một cột và điều hướng đáy có khoảng an toàn. Tôn trọng bàn phím ảo.
- Từ 640 px tăng lề lên 24 px, giữ một cột đọc.
- Từ 960 px có thể thêm thanh điều hướng 216 px và vùng đọc tối đa 680 px.
- Từ 1280 px thêm cột phụ 280 px khi nội dung cần. Giới hạn khung 1280 px. Messenger ưu tiên chiều rộng vùng chat.

## Animation Guidelines

Đổi màu 120 ms, mở menu 160 ms, dialog 200 ms ease-out. Ưu tiên opacity và transform. Không chiếm quyền cuộn, không parallax trên feed, không tự động nhảy tới tin mới khi đang đọc. Khi prefers-reduced-motion là reduce, bỏ dịch chuyển, hiệu ứng cuộn và shimmer.

## Accessibility Guidelines

Đặt mục tiêu WCAG 2.2 AA. Tương phản chữ thường ít nhất 4.5:1, chữ lớn và dấu hiệu điều khiển 3:1. Focus rõ 2 px cách 2 px, không bị thanh cố định che. Dùng thứ tự DOM hợp lý, bỏ qua điều hướng, kiểm tra Tab, Shift+Tab, Enter, Space và Escape. Không khóa bàn phím ngoài dialog. Có alt theo mục đích ảnh, không đọc lại đồng hồ mỗi giây. Kiểm tra 320, 390, 768, 1024, 1440 px, zoom 200%, mạng chậm, tên dài và giảm chuyển động.
