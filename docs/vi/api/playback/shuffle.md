# sremote.shuffle

Bật, tắt hoặc đảo trạng thái phát ngẫu nhiên (shuffle) playlist trên các trình phát có hỗ trợ (Spotify, SoundCloud,...).

## Cú pháp
`sremote(target?, options?).shuffle(enable?)`

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `enable` | `boolean` | `undefined` | `true` để bật shuffle, `false` để tắt. Nếu bỏ qua, sẽ tự động đảo trạng thái hiện tại. |

## Giá trị trả về
Trả về một Promise chứa đối tượng `ActionResult` (`{ ok, data, error }`).

## Ví dụ
```javascript
// Đảo trạng thái trộn bài
await sremote().shuffle();

// Bật phát ngẫu nhiên cho instance Spotify
await sremote('spotify-instance').shuffle(true);
```
