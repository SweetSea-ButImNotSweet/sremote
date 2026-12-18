# sremote.isLive
Kiểm tra xem instance mục tiêu có đang phát luồng trực tiếp (`duration === Infinity` hoặc `adapter.isLive()`) hay không.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `boolean`: `true` nếu đang phát livestream, ngược lại trả về `false`.
