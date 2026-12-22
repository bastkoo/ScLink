# Frontend SchoLink

Áp dụng cho công việc giao diện trong frontend. Đọc DESIGN.md ở thư mục này. Khi mở riêng frontend, đọc trực tiếp các file bên dưới từ ../.agents/skills/ nếu trình chọn skill không liệt kê chúng. Chỉ nạp phần liên quan.

1. scholink-ui/SKILL.md định hướng sản phẩm và từng màn hình.
2. ui-designer/SKILL.md quyết định thứ bậc thông tin, bố cục, typography, khoảng cách và trạng thái.
3. vercel-react-best-practices/SKILL.md hướng dẫn React TypeScript, tải dữ liệu và hiệu năng. Dùng phần tương thích Vite, bỏ qua giả định Next.js.
4. web-design-guidelines/SKILL.md cùng references/command.md của skill để rà soát responsive, bàn phím, biểu mẫu, trạng thái và khả năng truy cập.
5. scroll-craft/SKILL.md chỉ khi trang cần kể chuyện bằng cuộn. Dùng nguyên tắc chuyển động phù hợp với React. Giữ cuộn tự nhiên trên News Feed và Messenger. Không tự chạy bootstrap, script, tải ảnh, gửi dữ liệu đến kie.ai, dùng khóa API hoặc thay ứng dụng bằng HTML mẫu.

Ưu tiên an toàn dữ liệu và khả năng truy cập trong mọi quyết định. Khi các hướng dẫn khác nhau, dùng SchoLink cho thẩm mỹ và quy tắc React cho chất lượng mã. Không đưa thông tin học sinh vào dịch vụ ngoài. Kiểm tra npm run lint và npm run build khi thay đổi mã.
