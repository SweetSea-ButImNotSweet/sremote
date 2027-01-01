# subtitle

Kích hoạt ngôn ngữ/track phụ đề, hoặc tắt phụ đề trên player mục tiêu (chainable).

## Cú pháp
`sremote(target?, options?).subtitle(track)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `track` | `string \| null` | **Bắt buộc** | Mã ngôn ngữ hoặc ID của track phụ đề (ví dụ: `'vi'`, `'en'`), hoặc `null` / `'off'` để tắt phụ đề. |
| `target` | `string \| HTMLElement` | `null` | Định danh instance, selector, tag hoặc thẻ DOM đích. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `FluentInstance` (`this`) để nối chuỗi; `await` trả về `ActionResult`.

## Trạng thái liên quan
- `sremote(target).state.subtitles`: Getter đồng bộ trả về danh sách các track phụ đề có sẵn.
