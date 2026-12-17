# tag / untag / instances.getByTag
Gắn, gỡ và tra cứu nhãn (tag) theo mô hình 1-N cho các media target (CSS selector, phần tử DOM hoặc instance).

## Cú pháp
- `sremote(target).tag(tagName)`
- `sremote(target).untag(tagName)`
- `sremote.instances.getByTag(tagName)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | **Bắt buộc** | CSS selector (vd: `'.feed-video'`), phần tử DOM hoặc tag/instance. |
| `tagName` | `string` | **Bắt buộc** | Tên tag cần gắn, gỡ hoặc tra cứu (vd: `'bgm'`). |

## Gắn trực tiếp bằng thuộc tính HTML
Có thể gắn sẵn trên thẻ HTML thông qua `data-sremote-tag` (nhiều tag cách nhau bởi dấu cách hoặc dấu phẩy):
```html
<iframe src="..." data-sremote-tag="bgm hero"></iframe>
```

## Ví dụ
```javascript
// Gắn tag trực tiếp qua chuỗi fluent
await sremote('#hero-video').tag('main').play();

// Điều khiển tất cả media mang tag 'feed' chỉ với 1 lệnh
await sremote('feed').pause();

// Tra cứu danh sách instance theo tag
const feedInstances = sremote.instances.getByTag('feed');
```
