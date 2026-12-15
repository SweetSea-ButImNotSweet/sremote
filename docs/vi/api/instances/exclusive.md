# sremote.instances.exclusive

Đọc hoặc thiết lập chế độ phát độc quyền giữa các media instance.

## Cú pháp
`sremote.instances.exclusive(mode?, key?)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `mode` | `'auto' \| string \| null` | `undefined` | Nếu bỏ qua (`undefined`), trả về chế độ hiện tại. Truyền `'auto'`, `instanceId` cụ thể, hoặc `null` để tắt. |
| `key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về chế độ độc quyền hiện tại (`'auto'`, `instanceId`, hoặc `null`).
