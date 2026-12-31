# sremote.instances.list

Lấy danh sách tất cả các media instance (iframe, DOM media, và custom adapter) đang hoạt động.

## Tham số
| Tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `key` | `string` | `null` | Passkey xác thực nếu đã bật domain lock. |

## Giá trị trả về
Trả về một mảng `Array<SRemoteInstanceInfo>`, mỗi phần tử gồm:
- `target` (`Element | object`): Tham chiếu target (`HTMLIFrameElement`, `HTMLMediaElement`, hoặc custom adapter).
- `element` (`Element | null`): DOM element gắn kèm (nếu có).
- `location` (`string`): URL của frame chứa media.
- `origin` (`string`): Origin của frame.
- `tags` (`string[]`): Danh sách tag đã gắn cho instance.
- `note` (`string`): Nhãn mô tả (gắn qua `sremote(target).note(...)`).
- `mediaType` (`'video' | 'audio' | 'mediasession' | 'adapter'`): Phân loại nguồn phát.
- `capabilities` (`SRemoteCapabilities | null`): Ma trận tính năng mà instance này hỗ trợ.
- `mediaState` (`SRemoteMediaState | null`): Trạng thái phát chi tiết của media.
- `status` (`'ready' | 'connecting' | 'disconnected'`): Trạng thái kết nối.
