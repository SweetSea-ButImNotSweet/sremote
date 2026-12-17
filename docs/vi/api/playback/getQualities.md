# getQualities

Truy vấn danh sách các mức chất lượng / độ phân giải mà media hoặc adapter mục tiêu đang hỗ trợ (100% fluent & chainable).

## Cú pháp
`sremote(target?, options?).getQualities()`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Định danh instance, selector, tag hoặc thẻ DOM đích cần truy vấn. |
| `options.key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về `FluentInstance` (`this`) để nối chuỗi. Khi `await` ở cuối chuỗi sẽ nhận được `ActionResult<QualityDTO[] | string[]>`, hoặc đọc giữa chuỗi bằng `.tap((state, res) => ...)`:

```js
// Đọc kết quả ở cuối chuỗi
const res = await sremote('#player').getQualities();

// Hoặc đọc giữa chuỗi mà không ngắt fluent chain
await sremote('#player')
  .getQualities()
  .tap((_state, res) => console.log('Qualities:', res.data))
  .play();
```
