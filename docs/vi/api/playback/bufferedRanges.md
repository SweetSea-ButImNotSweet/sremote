# sremote.bufferedRanges
Trả về danh sách các khoảng thời gian đã được tải đệm (buffered) từ snapshot mới nhất của instance.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `Array<{ start: number, end: number }>`: Mảng các khoảng thời gian đã đệm (tính bằng giây).
