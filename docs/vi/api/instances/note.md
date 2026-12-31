# sremote.instances.note
Gán ghi chú mô tả (label) cho media instance để dễ phân biệt trong môi trường nhiều player.

## Cách dùng Fluent (Khuyên dùng)
```javascript
sremote('#hero-player').note('Main Video');
```

## Tham số
| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `targetOrMap` | `Element \| object \| string \| Map` | **Bắt buộc** | Target (`Element`, adapter, selector, tag) hoặc một `Map` ánh xạ target → ghi chú. |
| `note` | `string` | — | Chuỗi ghi chú khi truyền một target đơn lẻ. |
