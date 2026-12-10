// Lop Service: noi chua "luat nghiep vu" lien quan toi audio.
// Service KHONG biet gi ve HTTP (request/response) - no chi nhan du lieu, xu ly, tra ket qua.
//
// Luong hoat dong (tu khi co doi tuong goi den khi tra ket qua):
//   1. Tinh "chia khoa cache" (hash cua van ban + giong doc)
//   2. Tra trong bang audio_chapters (Postgres) xem da tao truoc do chua -> co thi tra ve luon URL cu
//   3. Chua co -> goi AI that su (FPT.AI) de tao file mp3
//   4. Tai file mp3 len Cloudflare R2 (object storage) -> nhan ve URL cong khai
//   5. Luu metadata (KHONG luu file nhi phan) vao Postgres -> tra URL do ve cho client
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  STORAGE_PROVIDER,
  StorageProvider,
} from '../storage/storage-provider.interface';
import { AudioChaptersRepository } from './audio-chapters.repository';
import { TTS_PROVIDER, TtsProvider } from './providers/tts-provider.interface';

// Giong doc mac dinh: giong nu tieng Viet, mien Bac, tu nhien (giong chinh thuc cua FPT.AI)
const DEFAULT_VOICE = 'Kore';
// Ten nha cung cap AI dang dung - ghi lai trong DB de biet audio nay tao boi dau
const PROVIDER_NAME = 'gemini';
// FPT.AI gioi han toi da 5000 ky tu/request - van ban dai hon phai chia nho ra nhieu doan
const GIOI_HAN_KY_TU_MOI_DOAN = 4500; // De du 500 ky tu an toan so voi gioi han 5000 cua FPT

// Ket qua tra ve cho Controller sau khi tao (hoac lay cache) xong 1 audio
export interface KetQuaTaoAudio {
  url: string; // URL cong khai de phat/tai truc tiep (tren R2 hoac o dia cuc bo khi dev)
  cached: boolean; // true = lay tu cache (da tao truoc do), false = vua goi AI tao moi
  durationEstimateSeconds: number; // Thoi luong uoc tinh (giay), dung hien thi cho nguoi dung
  sizeBytes: number; // Dung luong file (byte)
}

@Injectable()
export class AudioService {
  private readonly logger = new Logger(AudioService.name);

  constructor(
    // "Tiem" (inject) provider TTS theo token TTS_PROVIDER - hien dang la FptTtsProvider,
    // nhung co the doi sang provider khac (vd ElevenLabs) ma khong sua file nay
    @Inject(TTS_PROVIDER) private readonly ttsProvider: TtsProvider,
    // "Tiem" provider luu tru theo token STORAGE_PROVIDER - hien dang la R2StorageProvider
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: StorageProvider,
    // Repository thao tac voi bang audio_chapters trong Postgres
    private readonly audioChapters: AudioChaptersRepository,
  ) {}

  // Tao (hoac lay lai tu cache) audio cho mot doan van ban
  async generateAudio(text: string, voiceId: string = DEFAULT_VOICE): Promise<KetQuaTaoAudio> {
    const textHash = this.audioChapters.computeTextHash(text, voiceId);

    // Buoc 1: kiem tra Postgres xem van ban + giong doc nay da tung tao audio chua
    const daCo = await this.audioChapters.timTheoHash(textHash, voiceId);
    if (daCo) {
      this.logger.log(`Cache hit (text_hash=${textHash.slice(0, 8)}...) -> tra ve URL co san`);
      return {
        url: daCo.publicUrl,
        cached: true,
        durationEstimateSeconds: daCo.durationSeconds ?? this.estimateDurationSeconds(text),
        sizeBytes: daCo.sizeBytes ?? 0,
      };
    }

    // Buoc 2: chua co -> goi AI that su (FPT.AI) de tao file audio
    this.logger.log(`Cache miss -> goi provider AI (${PROVIDER_NAME}) de tao audio moi`);

    // FPT.AI gioi han 5000 ky tu/request -> chia van ban dai thanh nhieu doan nho,
    // goi AI tao tung doan roi noi (concat) cac file mp3 lai thanh 1 file hoan chinh
    const cacDoan = this.chiaVanBanDaiThanhDoan(text);
    this.logger.log(`Van ban duoc chia thanh ${cacDoan.length} doan de goi AI`);

    const cacBufferDoan: Buffer[] = [];
    let mimeType = 'audio/mpeg';
    for (const [chiSo, doan] of cacDoan.entries()) {
      this.logger.log(`Dang tao doan ${chiSo + 1}/${cacDoan.length} (${doan.length} ky tu)...`);
      const ketQuaDoan = await this.ttsProvider.synthesize({ text: doan, voiceId });
      cacBufferDoan.push(ketQuaDoan.audioBuffer);
      mimeType = ketQuaDoan.mimeType;
    }
    // Noi cac file mp3 nho lai thanh 1 file duy nhat (noi byte truc tiep - du dung cho
    // cac doan audio cung dinh dang/bitrate lien tiep nhau, khong can cong cu ffmpeg rieng)
    const audioBuffer = Buffer.concat(cacBufferDoan);

    // Buoc 3: tai file len noi luu tru (Cloudflare R2 hoac o dia cuc bo khi dev)
    const storageKey = `audio/${textHash}.mp3`;
    const uploadResult = await this.storageProvider.upload({
      key: storageKey,
      body: audioBuffer,
      contentType: mimeType,
    });

    const durationEstimateSeconds = this.estimateDurationSeconds(text);

    // Buoc 4: luu metadata vao Postgres (bang audio_chapters) - KHONG luu du lieu nhi phan o day
    await this.audioChapters.luu({
      textHash,
      voice: voiceId,
      provider: PROVIDER_NAME,
      storageKey: uploadResult.storageKey,
      publicUrl: uploadResult.publicUrl,
      durationSeconds: durationEstimateSeconds,
      sizeBytes: uploadResult.sizeBytes,
    });

    return {
      url: uploadResult.publicUrl,
      cached: false,
      durationEstimateSeconds,
      sizeBytes: uploadResult.sizeBytes,
    };
  }
    // CHI DOC cache - KHONG goi AI, KHONG ton phi. Dung cho MEMBER tra cuu audio da co san.
  async kiemTraCache(text: string, voiceId: string = DEFAULT_VOICE) {
    const textHash = this.audioChapters.computeTextHash(text, voiceId);
    const daCo = await this.audioChapters.timTheoHash(textHash, voiceId);
    if (!daCo) return null;
    return {
      url: daCo.publicUrl,
      durationEstimateSeconds: daCo.durationSeconds ?? this.estimateDurationSeconds(text),
      sizeBytes: daCo.sizeBytes ?? 0,
    };
  }
  // Uoc luong thoi luong doc (giay) dua tren so tu, de hien thi cho nguoi dung truoc khi nghe
  // (145 tu/phut la toc do doc truyen trung binh cua giong AI truyen cam)
  private estimateDurationSeconds(text: string): number {
    const wordCount = text.trim().split(/\s+/).length; // Dem so tu (tach boi khoang trang)
    const wordsPerMinute = 145;
    return Math.round((wordCount / wordsPerMinute) * 60);
  }

  // Chia 1 van ban dai thanh nhieu doan nho (<= GIOI_HAN_KY_TU_MOI_DOAN ky tu/doan),
  // uu tien cat tai cho xuong dong hoac dau cham de khong lam gay cau giua chung
  private chiaVanBanDaiThanhDoan(text: string): string[] {
    if (text.length <= GIOI_HAN_KY_TU_MOI_DOAN) return [text]; // Van ban ngan -> khong can chia

    const cacDoan: string[] = [];
    let conLai = text;

    while (conLai.length > GIOI_HAN_KY_TU_MOI_DOAN) {
      // Tim vi tri cat tot nhat trong gioi han: uu tien xuong dong, roi den dau cham/dau phay
      const vungTim = conLai.slice(0, GIOI_HAN_KY_TU_MOI_DOAN);
      let viTriCat =
        vungTim.lastIndexOf('\n\n') > 0
          ? vungTim.lastIndexOf('\n\n')
          : vungTim.lastIndexOf('\n') > 0
            ? vungTim.lastIndexOf('\n')
            : vungTim.lastIndexOf('. ') > 0
              ? vungTim.lastIndexOf('. ') + 1 // +1 de giu lai dau cham o doan truoc
              : -1;

      // Khong tim thay diem ngat hop ly nao -> danh phai cat cung (truong hop rat hiem)
      if (viTriCat <= 0) viTriCat = GIOI_HAN_KY_TU_MOI_DOAN;

      cacDoan.push(conLai.slice(0, viTriCat).trim());
      conLai = conLai.slice(viTriCat).trim();
    }
    if (conLai.length > 0) cacDoan.push(conLai);

    return cacDoan;
  }
}
