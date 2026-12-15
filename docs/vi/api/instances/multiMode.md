# sremote.instances.multiMode

Đọc hoặc cấu hình chế độ nhận diện đa media.

## Cú pháp
`sremote.instances.multiMode(mode?, key?)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `mode` | `boolean \| null` | `undefined` | Nếu bỏ qua (`undefined`), trả về trạng thái hiện tại. Truyền `true` (ép đa media), `false` (đơn media), hoặc `null` (tự động). |
| `key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `boolean` cho biết chế độ đa media có đang bật hay không.
