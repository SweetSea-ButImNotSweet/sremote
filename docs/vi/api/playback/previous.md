# previous

Quay lại bài hát hoặc video trước đó trong danh sách phát (chainable).

## Cú pháp
`sremote(target?, options?).previous()`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Định danh instance, selector, tag hoặc thẻ DOM đích. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `FluentInstance` (`this`) để nối chuỗi; `await` trả về `ActionResult`.

## Hàm liên quan
- [`next`](./next.md): Chuyển sang bài tiếp theo.
