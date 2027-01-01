# quality

Thiết lập chất lượng / độ phân giải video trên player hoặc iframe đích (chainable).

## Cú pháp
`sremote(target?, options?).quality(level)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `level` | `string \| number` | **Bắt buộc** | Mức chất lượng mong muốn (ví dụ: `'1080p'`, `'720p'`, `'480p'`, `'auto'`, hoặc số pixel chiều cao `1080`). |
| `target` | `string \| HTMLElement` | `null` | Định danh instance, selector, tag hoặc thẻ DOM đích. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `FluentInstance` (`this`) để nối chuỗi; `await` trả về `ActionResult`.

## Trạng thái liên quan
- `sremote(target).state.qualities`: Getter đồng bộ trả về danh sách độ phân giải được hỗ trợ.
