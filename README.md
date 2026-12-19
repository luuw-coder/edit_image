# PixelForge — Trình chỉnh sửa ảnh trên web (100% client)

Raster editor kiểu Photoshop chạy hoàn toàn phía trình duyệt: HTML5 Canvas + CSS + JavaScript thuần, không backend.

## Chạy thử
- Mở trực tiếp file `index.html`, hoặc
- Deploy lên GitHub Pages: push repo này rồi bật **Settings → Pages** (branch `main`, thư mục gốc).
  Demo: https://luuw-coder.github.io/edit_image/

## Tính năng
- Giao diện tối: toolbar trái, canvas giữa (zoom cuộn chuột, pan giữ Space), panel Layers phải, thanh thuộc tính tool, status bar tọa độ + zoom.
- Layers nâng cao: thêm/xóa/nhân đôi, ẩn/hiện, đổi tên, kéo thả sắp xếp, opacity, blend mode, merge down/flatten, Clipping Mask, Layer Mask, Layer Styles (drop shadow, stroke).
- Chọn & biến đổi: rect/ellipse, lasso/polygon, Magic Wand (tolerance), crop tỉ lệ 1:1 / 16:9 / tự do, xoay/lật/kéo dãn, guides & snap.
- Vẽ & retouch: Brush/Pencil, Eraser, Fill bucket, Gradient, Eyedropper + swatches, Text, Shapes, Smudge/Clone.
- Bộ lọc: Brightness, Contrast, Saturation, Hue, Grayscale, Invert, Blur, Sharpen — xem trước realtime, áp theo layer/vùng chọn.
- Undo/Redo nhiều bước, phím tắt (B E G T V, Ctrl+Z, Ctrl+Shift+Z…), mở PNG/JPG/WebP, canvas tùy chỉnh, autosave IndexedDB, lưu/mở dự án JSON, xuất PNG/JPG chất lượng tùy chỉnh.
- ✂️ **Xóa nền thông minh (Magic Cut)**: flood-fill theo độ tương đồng CỤC BỘ + thành phần liên thông + despeckle/feather — không xóa lan các vùng "màu gần giống" bị ngăn cách, có bút Giữ lại/Xóa bỏ để tinh chỉnh.
- 🔍 **Phóng to siêu phân giải**: 2× (1px→4px) / 4× bằng Lanczos-3 + unsharp mask thích ứng, không vỡ hạt răng cưa, file nhẹ.

## Cấu trúc
