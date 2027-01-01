# swap
Hoán đổi nóng (hot-swap) nguồn phát hoặc provider đang chạy trên player mục tiêu (chainable qua `sremote(target?, options?).swap(source)`, tự động fallback về `load` nếu adapter không cài đặt `swap`).

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `source` | `string \| { src?: string, url?: string, [key: string]: any }` | **Bắt buộc** | Chuỗi URL nguồn mới hoặc object cấu hình nguồn phát. |
| `target` | `string \| HTMLElement` | `null` | Truyền vào `sremote(target?, options?)`: CSS selector, tag hoặc phần tử DOM. |
| `options.key` | `string` | `null` | Passkey xác thực nếu domain bị khoá. |

## Giá trị trả về
- `Promise<ActionResult>`: Hoàn thành với `{ ok, data, error }` và phát sự kiện `provider:swapped` khi hỗ trợ.
