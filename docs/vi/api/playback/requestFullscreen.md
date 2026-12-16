# sremote.requestFullscreen
Yêu cầu bật chế độ toàn màn hình trên thẻ iframe/media phía trang chủ, tự động fallback xuống driver (`enterFullscreen`) nếu cần.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `Promise<ActionResult>`: Hoàn thành với `{ ok, data, error }`.
