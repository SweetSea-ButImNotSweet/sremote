# sremote.play
Gửi lệnh phát (play) tới media trong iframe hoặc custom adapter.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `Element \| object \| string` | `null` | Định danh của media instance muốn điều khiển. Nếu để trống, sẽ áp dụng cho instance đang hoạt động gần nhất (hoặc tất cả nếu truyền `'all'`). |
| `key` | `string` | `null` | Passkey xác thực nếu domain bị khoá. |

## Lưu ý
- Khi có nhiều media cùng hoạt động mà không chỉ định `target` (tag, CSS selector, phần tử DOM hoặc `'all'`), lệnh sẽ trả về lỗi `ERROR_CODE.INVALID_ARGUMENT`.
- Có thể truyền `target = 'all'` để phát đồng thời toàn bộ các media đã kết nối.
- **Trường hợp `MISSING_MEDIA_SOURCE`**: Nếu website/iframe tạo thẻ `<video>` hoặc `<audio>` rỗng nhưng chưa nạp `src` (hoặc `MediaSource`) và `readyState = 0` (thường gặp khi trang web đợi người dùng click nút Play của họ trước), lệnh `play()` sẽ log cảnh báo và trả về `{ error: 'MISSING_MEDIA_SOURCE' }` để báo hiệu media chưa có dữ liệu phát.

