# sremote.isFullscreen
Kiểm tra xem player hoặc thẻ iframe mục tiêu hiện có đang ở chế độ toàn màn hình hay không.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `boolean`: `true` nếu đang ở chế độ toàn màn hình, ngược lại trả về `false`.
