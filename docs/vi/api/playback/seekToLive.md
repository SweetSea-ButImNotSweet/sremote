# seekToLive
Tua luồng phát trực tiếp (livestream) tới điểm live mới nhất (chainable qua `sremote(target?, options?).seekToLive()`, sử dụng adapter hoặc vùng `seekable`/`buffered` gốc).

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Truyền vào `sremote(target?, options?)`: CSS selector, tag hoặc phần tử DOM. |
| `options.key` | `string` | `null` | Passkey xác thực nếu domain bị khoá. |

## Giá trị trả về
- `Promise<ActionResult>`: Hoàn thành với `{ ok, data, error }`.
