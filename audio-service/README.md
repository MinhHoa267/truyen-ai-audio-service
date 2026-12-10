# Audio Service (NestJS) — Truyện AI

Dịch vụ tạo audio đọc truyện bằng AI (Text-to-Speech), dùng **API chính thức của FPT.AI**
(https://fpt.ai) — công ty Việt Nam, có tài liệu công khai, cần đăng ký tài khoản lấy API key
(không phải một "mẹo" miễn phí không chính thống, và **không phải Google**).

Audio tạo ra được lưu trên **Cloudflare R2** (object storage, có gói free 10GB) — Postgres
(Neon, cùng CSDL với backend Next.js) chỉ lưu **metadata** (đường dẫn, thời lượng, dung lượng...),
không lưu file nhị phân. Xem giải thích chi tiết "vì sao" trong file docx đi kèm.

## Cài đặt & chạy

```bash
cd audio-service
npm install
cp .env.example .env
```

Mở `.env` và điền:
- `DATABASE_URL` — **dùng đúng chuỗi kết nối Postgres (Neon) mà backend Next.js đang dùng** (copy từ `backend/.env.local`)
- `FPT_AI_API_KEY` — lấy tại https://console.fpt.ai (xem hướng dẫn trong docx)
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL` — lấy tại https://dash.cloudflare.com (xem hướng dẫn trong docx)

```bash
npm run start:dev        # chạy server tại http://localhost:3001
```

Chưa kịp tạo tài khoản R2? Đặt tạm `STORAGE_DRIVER=local` trong `.env` để chạy thử toàn bộ
luồng (API vẫn gọi FPT.AI thật, chỉ khác chỗ lưu file) — khi có tài khoản R2 chỉ cần đổi lại
`STORAGE_DRIVER=r2`, không phải sửa code.

## Gọi thử API

```bash
curl -X POST http://localhost:3001/audio/generate \
  -H "Content-Type: application/json" \
  -d '{"text":"Xin chào, đây là bài kiểm tra giọng đọc AI.","voiceId":"banmai"}'
```

Kết quả trả về JSON:
```json
{
  "url": "https://pub-xxxxxxxx.r2.dev/audio/<hash>.mp3",
  "cached": false,
  "durationEstimateSeconds": 4,
  "sizeBytes": 38421
}
```
→ Dùng thẳng `url` trong thẻ `<audio src="...">` ở frontend để phát.

Gọi lại **đúng văn bản + giọng đọc đó** lần nữa sẽ trả về `"cached": true` gần như ngay lập tức
(không gọi lại FPT.AI) — vì đã tra được trong bảng `audio_chapters`.

## Tạo audio truyện 30 phút có sẵn trong `assets/story.txt`

```bash
npm run generate:story
```

Script tự động chia truyện thành nhiều đoạn ≤ 4500 ký tự (giới hạn của FPT.AI là 5000
ký tự/request), gọi AI tạo từng đoạn, nối lại thành 1 file, tải lên R2, rồi tải thêm 1 bản
về `storage/truyen-mua-thang-gieng.mp3` để nghe thử ngay trên máy.

## Cấu trúc

```
src/
├─ main.ts                              → khởi động server, bật validate dữ liệu, phục vụ file tĩnh (chế độ local)
├─ app.module.ts                        → module gốc
├─ database/
│  └─ database.module.ts                → tạo Pool kết nối Postgres (Neon) dùng chung
└─ audio/
   ├─ audio.controller.ts               → nhận HTTP request POST /audio/generate
   ├─ audio.service.ts                  → luật nghiệp vụ: cache theo DB, chia đoạn văn bản dài, gọi provider, upload storage
   ├─ audio-chapters.repository.ts      → các câu SQL thao tác bảng audio_chapters
   ├─ dto/generate-audio.dto.ts         → khuôn dữ liệu đầu vào (chặn field lạ)
   └─ providers/
      ├─ tts-provider.interface.ts      → "hợp đồng" chung cho mọi nhà cung cấp AI nói
      ├─ fpt-tts.provider.ts            → cài đặt cụ thể bằng API chính thức FPT.AI (ĐANG DÙNG)
      └─ edge-tts.provider.ts           → (giữ lại tham khảo) bản Microsoft Edge TTS trước đây
storage/ (ngoài src/)
└─ storage-provider.interface.ts, r2-storage.provider.ts, local-disk-storage.provider.ts
scripts/generate-story-audio.ts         → script dòng lệnh tạo file audio cho cả truyện
```

## Đổi sang nhà cung cấp AI khác (vd ElevenLabs, OpenAI TTS)

Chỉ cần viết thêm 1 class mới implement `TtsProvider`
(xem `providers/fpt-tts.provider.ts` làm mẫu), rồi đổi dòng
`useClass: FptTtsProvider` trong `audio.module.ts` sang class mới.
`AudioService` và `AudioController` không cần sửa gì.

## Đổi nơi lưu trữ (vd AWS S3 thay vì Cloudflare R2)

Tương tự: viết 1 class mới implement `StorageProvider`
(xem `storage/r2-storage.provider.ts` làm mẫu — vì R2 tương thích chuẩn S3 nên code AWS S3
gần như giữ nguyên, chỉ đổi `endpoint`), rồi thêm lựa chọn trong factory của `STORAGE_PROVIDER`
ở `audio.module.ts`.
