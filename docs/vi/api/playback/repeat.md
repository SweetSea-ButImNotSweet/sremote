# sremote.repeat

Cấu hình chế độ lặp lại bài hát hoặc danh sách phát trên các provider có hỗ trợ.

## Cú pháp
`sremote(target?, options?).repeat(mode?)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `mode` | `'off' \| 'all' \| 'one' \| boolean` | `'all'` | Chế độ lặp lại: `'off'` (tắt lặp lại), `'all'` (lặp lại toàn bộ danh sách), `'one'` (lặp lại 1 bài hiện tại), hoặc boolean (`true` tương đương `'all'`, `false` tương đương `'off'`). |

## Giá trị trả về
Trả về một Promise chứa đối tượng `ActionResult` (`{ ok, data, error }`).

## Ví dụ
```javascript
// Lặp lại 1 bài hiện tại
await sremote().repeat('one');

// Tắt lặp lại
await sremote().repeat('off');
```
