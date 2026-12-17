# getSubtitles

Truy vấn danh sách các track phụ đề / caption có sẵn của media mục tiêu (100% fluent & chainable).

## Cú pháp
`sremote(target?, options?).getSubtitles()`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Định danh instance, selector, tag hoặc thẻ DOM đích cần truy vấn. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `FluentInstance` (`this`) để nối chuỗi. Khi `await` ở cuối chuỗi sẽ nhận được `ActionResult<SubtitleDTO[]>`, hoặc đọc giữa chuỗi bằng `.tap((state, res) => ...)`:

```js
// Đọc kết quả ở cuối chuỗi
const res = await sremote('#player').getSubtitles();

// Hoặc đọc giữa chuỗi
await sremote('#player')
  .getSubtitles()
  .tap((_state, res) => console.log('Subtitles:', res.data))
  .play();
```
