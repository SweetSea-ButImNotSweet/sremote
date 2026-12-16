# sremote.exitFullscreen
Thoát chế độ toàn màn hình trên trang chủ và/hoặc trình phát đích (`exitFullscreen`).

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `Promise<ActionResult>`: Hoàn thành với `{ ok, data, error }`.
