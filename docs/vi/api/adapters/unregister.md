# sremote.adapters.unregister
Gỡ bỏ Custom Adapter đã đăng ký trước đó trên trang cha.

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `object \| HTMLElement \| string` | `null` | Reference của adapter, DOM element đã claim, hoặc tag cần gỡ (nếu bỏ qua sẽ gỡ toàn bộ adapter đang đăng ký). |
| `key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
- `boolean`: Trả về `true` nếu gỡ thành công, `false` nếu thất bại.
