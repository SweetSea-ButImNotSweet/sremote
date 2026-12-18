# sremote.seekableRanges
Trả về danh sách các khoảng thời gian có thể tua (seekable) từ snapshot mới nhất của instance.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `Array<{ start: number, end: number }>`: Mảng các khoảng thời gian có thể tua (tính bằng giây).
