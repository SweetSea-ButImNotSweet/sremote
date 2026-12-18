# sremote.fullscreen
Bật, tắt hoặc đảo trạng thái toàn màn hình (Fullscreen) cho player hoặc thẻ iframe đích.

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `enable` | `boolean` | `true` | `true` để vào toàn màn hình, `false` để thoát. Truyền giá trị không phải boolean sẽ tự đảo theo `isFullscreen()`. |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, phần tử DOM hoặc `instanceId`. |

## Giá trị trả về
- `Promise<ActionResult>`: Hoàn thành với `{ ok, data, error }`.
