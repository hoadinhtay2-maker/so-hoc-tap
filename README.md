# Sổ học tập · Năm 3 — Liquid Glass Study Hub

Phiên bản nâng cấp toàn diện của **Sổ học tập · Năm 3**, được thiết kế lại theo ngôn ngữ **Apple Liquid Glass** (Light mặc định + Dark mode 1 chạm), tối ưu triển khai miễn phí trên **GitHub Pages** và hỗ trợ **đồng bộ 2 chiều với Google Sheets** qua **Google Apps Script**.

## Các tính năng nổi bật

1. **Giao diện Liquid Glass (Light & Dark)**:
   - Nền cực quang chuyển động mượt, lớp kính phản chiếu viền specular đa tầng và thanh điều hướng dạng pill nổi.
2. **Dashboard Mục tiêu & Biểu đồ trực quan**:
   - 4 thẻ KPI tổng quan: Tiến độ học kỳ, Hàng đợi ôn tập SRS hôm nay, Chuỗi ngày học (Study Streak), Thời gian tập trung Pomodoro.
   - Vòng tròn mục tiêu tuần (tùy chỉnh số bài/tuần & phút học/tuần), biểu đồ đường tích lũy học kỳ so với mục tiêu, biểu đồ cột hoạt động 7 ngày, Donut phân bổ trạng thái và biểu đồ tiến độ theo nhóm môn (gộp Lý thuyết + Thực tập `TT.`).
3. **Ôn tập ngắt quãng (Spaced Repetition System — Anki/RemNote)**:
   - Theo dõi chu kỳ ôn tập **1 → 3 → 7 → 14 → 30 ngày** cùng hàng đợi ôn tập hôm nay ngay trên Dashboard.
4. **Kho bài giảng đa chế độ (Notion / TickTick)**:
   - Xem dạng **Bảng** hoặc **Kanban Board** (kéo-thả đổi trạng thái), lọc theo nhóm môn, trạng thái, ưu tiên, tick nhanh `Docs – Minmin`, xem trực tiếp video **YouTube nhúng** trong chi tiết bài học và tìm nhanh bằng **`Ctrl + K`**.
5. **Lịch học & Đếm ngược Lịch thi (MyStudyLife)**:
   - Lịch tháng chấm màu theo loại sự kiện (Lịch thi, Thực hành, Hạn nộp, Ôn SRS) cùng timeline đếm ngược ngày còn lại.
6. **Pomodoro Deep Focus + Chuỗi ngày học (Forest)**:
   - Đồng hồ Pomodoro nổi góc màn hình (`25/5`, `50/10`, `15/3`), gắn trực tiếp vào bài học đang ôn, có chuông báo dịu và tự động cộng phút học vào biểu đồ & streak.
7. **Cẩm nang môn học & Bộ tính điểm dự kiến (Hệ số 1-2-7 / 1-3-6)**:
   - Lưu giữ đầy đủ 4 cẩm nang Y khoa Năm 3 và tính ngược ngay điểm Cuối kỳ tối thiểu cần đạt cho mục tiêu **A / B+ / B**.

---

## Chạy thử trên máy cá nhân

```bash
npm install
npm run dev
```

Build bản production:

```bash
npm run build
```

---

## Hướng dẫn Deploy lên GitHub Pages (3 bước)

1. Tạo một repository mới trên GitHub (ví dụ: `so-hoc-tap`).
2. Mở terminal tại thư mục dự án và đẩy code lên nhánh `main`:
   ```bash
   git init -b main
   git add .
   git commit -m "Upgrade So hoc tap v2 Liquid Glass"
   git remote add origin https://github.com/<TEN-USER-CUA-BAN>/so-hoc-tap.git
   git push -u origin main
   ```
3. Trên GitHub, vào **Settings → Pages → Build and deployment → Source** chọn **GitHub Actions**.
   Sau ~1 phút, workflow `.github/workflows/deploy.yml` sẽ tự động build và xuất bản trang web tại:
   `https://<TEN-USER-CUA-BAN>.github.io/so-hoc-tap/`

---

## Kết nối Đồng bộ 2 chiều với Google Sheet (Google Apps Script)

Mọi thay đổi được lưu tức thì trên trình duyệt (`localStorage`). Khi muốn đồng bộ dữ liệu giữa máy tính và điện thoại bằng Google Sheet cá nhân:

1. Mở Google Sheet **NĂM 3 - HKI** của bạn → chọn **Tiện ích mở rộng (Extensions) → Apps Script**.
2. Dán toàn bộ nội dung file [`google-apps-script/Code.gs`](google-apps-script/Code.gs) vào và bấm **Lưu**.
3. Chọn **Triển khai (Deploy) → Tùy chọn triển khai mới → Ứng dụng web**:
   - Thực thi với tư cách: **Tôi (Me)**
   - Ai có quyền truy cập: **Bất kỳ ai (Anyone)**
4. Sao chép URL Web App (`https://script.google.com/macros/s/.../exec`), bấm nút **Đồng bộ Sheet** trên thanh tiêu đề của ứng dụng web và dán URL vào.
5. Script sẽ tự tạo 2 tab riêng (`App_Lessons` và `App_State_JSON`) để đồng bộ an toàn mà không làm thay đổi định dạng tab gốc của bạn.
