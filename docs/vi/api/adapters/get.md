# sremote.adapters.get
Lấy đối tượng Custom Adapter đã đăng ký trước đó.

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `object \| HTMLElement \| string` | `null` | Reference của adapter, DOM element đã claim, hoặc tag của adapter cần lấy. Nếu bỏ qua và chỉ có 1 adapter thì trả về adapter đó. |
| `key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về đối tượng `adapter` tương ứng hoặc `null` nếu không tìm thấy.
