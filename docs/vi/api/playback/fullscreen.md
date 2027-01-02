# fullscreen
Bật, tắt hoặc đảo trạng thái toàn màn hình (Fullscreen) cho player hoặc thẻ iframe đích (chainable qua `sremote(target?, options?).fullscreen(enable?)`).

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `enable` | `boolean` | `true` | `true` để vào toàn màn hình, `false` để thoát. Truyền giá trị không phải boolean sẽ tự đảo theo `state.fullscreen`. |
| `target` | `string \| HTMLElement` | `null` | Truyền vào `sremote(target?, options?)`: CSS selector, tag hoặc phần tử DOM. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
- `Promise<ActionResult>`: Hoàn thành với `{ ok, data, error }`.
