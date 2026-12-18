# next

Chuyển sang bài hát hoặc video tiếp theo trong danh sách phát (chainable).

## Cú pháp
`sremote(target?, options?).next()`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Định danh instance, selector, tag hoặc thẻ DOM đích. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `FluentInstance` (`this`) để nối chuỗi; `await` trả về `ActionResult`.

## Hàm liên quan
- [`previous`](./previous.md): Quay lại bài hát / video trước đó.
