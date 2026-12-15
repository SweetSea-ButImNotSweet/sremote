# sremote.instances.tag / untag / getByTag
Gắn, gỡ và tra cứu nhãn (tag) theo mô hình 1-N cho các media target (CSS selector, phần tử DOM hoặc instance).

## Cú pháp
- `sremote.instances.tag(target, tagName, key?)`
- `sremote.instances.untag(tagName, target?, key?)`
- `sremote.instances.getByTag(tagName, key?)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | **Bắt buộc** (với `tag`) | CSS selector (vd: `'.feed-video'`), phần tử DOM hoặc tag/instance. |
| `tagName` | `string` | **Bắt buộc** | Tên tag cần gắn, gỡ hoặc tra cứu (vd: `'bgm'`). |
| `key` | `string` | `null` | Passkey xác thực nếu domain bị khoá. |

## Gắn trực tiếp bằng thuộc tính HTML
Có thể gắn sẵn trên thẻ HTML thông qua `data-sremote-tag` (nhiều tag cách nhau bởi dấu cách hoặc dấu phẩy):
```html
<iframe src="..." data-sremote-tag="bgm hero"></iframe>
```

## Ví dụ
```javascript
// Gắn tag 1-N cho nhiều player cùng lúc
sremote.instances.tag('.feed-video', 'feed');

// Điều khiển tất cả media mang tag 'feed' chỉ với 1 lệnh
await sremote('feed').pause();

// Hoặc gọi nối chuỗi qua fluent API
await sremote('#hero-video').tag('main').play();

// Tra cứu danh sách instance theo tag
const feedInstances = sremote.instances.getByTag('feed');
```
