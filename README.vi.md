# Short Video Auto Scroll

[English](README.md) | **Tiếng Việt**

Extension trình duyệt (Manifest V3) giúp **tự động chuyển sang video ngắn tiếp theo** khi xem hết hoặc khi gặp quảng cáo — **không cướp chuột**, **không cần focus cửa sổ**, hoạt động ổn định cả khi chuyển tab, thu nhỏ cửa sổ hoặc xem Video Popout (Picture-in-Picture).

## Tính năng chính

- **Hỗ trợ 4 nền tảng video ngắn**:
  - YouTube Shorts (`youtube.com/shorts/*`)
  - Facebook Reels (`facebook.com/reel/*`, `facebook.com/reels/*`)
  - TikTok (`tiktok.com/*`)
  - Instagram Reels (`instagram.com/reels/*`, `instagram.com/reel/*`)
- **Không cướp chuột & không cần focus**: Tương tác trực tiếp qua DOM API (`.click()`, `scrollBy`, sự kiện nội bộ trong tab), không chiếm chuột hệ thống và không đòi cửa sổ trình duyệt phải được focus.
- **Tự động bỏ qua quảng cáo (Auto-Skip Ads)**: Nhận diện video `Sponsored` / `Được tài trợ` / `Quảng cáo` (hỗ trợ cả tiếng Việt & tiếng Anh, kể cả thẻ quảng cáo góc dưới-trái trên YouTube Shorts và thẻ mã hóa trên Facebook Reels) rồi tự lướt qua kèm cơ chế chống nhảy đúp.
- **Hoạt động khi ẩn tab / thu nhỏ / Picture-in-Picture**: Kết hợp timer nội bộ, Web Worker, background heartbeat và `visibility-guard` (`MAIN` world) giúp video không bị web tự pause khi bạn chuyển tab hoặc mở cửa sổ nổi (Opera GX Video Popout / PiP).
- **Bật/Tắt 1 lần dùng chung mọi tab**: Áp dụng tức thì không cần F5, tự động bơm script vào tab đang mở nếu thiếu.
- **Tùy chỉnh tiện lợi**:
  - Độ trễ trước khi chuyển video (`0.0s – 3.0s`).
  - Tự tạm dừng chuyển video khi bạn đang gõ bình luận.
  - Hiển thị tiến độ phát trực tiếp và bộ đếm số quảng cáo đã bỏ qua.

## Hướng dẫn cài đặt (Chrome / Edge / Brave / Opera GX / Cốc Cốc)

1. Tải hoặc clone repository này về máy:
   ```bash
   git clone https://github.com/tuan0324/short-video-auto-scroll.git
   ```
2. Mở trang quản lý tiện ích của trình duyệt:
   - Chrome / Brave / Cốc Cốc: `chrome://extensions`
   - Microsoft Edge: `edge://extensions`
   - Opera / Opera GX: `opera://extensions`
3. Bật **Developer mode** (*Chế độ dành cho nhà phát triển*).
4. Bấm **Load unpacked** (*Tải tiện ích đã giải nén*) và chọn thư mục `short-video-auto-scroll`.
5. Ghim (Pin) icon **Short Video Auto Scroll** lên thanh công cụ và gạt công tắc **Bật** 1 lần duy nhất.

## Cấu trúc thư mục

```text
short-video-auto-scroll/
├── manifest.json               # Cấu hình Extension Manifest V3
├── background.js               # Quản lý trạng thái chung, badge ON, heartbeat & auto-inject
├── content/
│   ├── visibility-guard.js     # Giữ trạng thái visible (MAIN world) khi ẩn tab
│   ├── detector.js             # Phát hiện kết thúc video (ended / near-end / loop-wrap)
│   ├── adapters.js             # Bộ nhận diện nền tảng, nhận diện quảng cáo & chuyển video
│   └── controller.js           # Điều phối vòng lặp theo dõi, chống nhảy đúp & skip ad
├── popup/
│   ├── popup.html              # Giao diện điều khiển
│   ├── popup.css               # Style dark glassmorphism
│   └── popup.js                # Logic popup & cập nhật trạng thái trực tiếp
├── icons/                      # Bộ icon PNG (16, 48, 128)
└── tests/
    └── detector.test.js        # Unit test chạy bằng Node.js thuần
```

## Chạy kiểm thử (Unit Tests)

Yêu cầu Node.js >= 18:

```bash
node tests/detector.test.js
```

## License

MIT
