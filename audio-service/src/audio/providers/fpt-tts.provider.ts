// Provider cu the: dung API CHINH THUC cua FPT.AI (https://fpt.ai) - cong ty Viet Nam,
// co tai lieu ro rang, can dang ky tai khoan + API key (khac voi Microsoft Edge TTS la 1 "meo" mien phi
// khong chinh thong - phu hop khi giao vien yeu cau phai dung mot API AI "that su").
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SynthesizeOptions,
  SynthesizeResult,
  TtsProvider,
} from './tts-provider.interface';

// Dia chi API chinh thuc theo tai lieu: https://docs.fpt.ai/docs/en/speech/api/text-to-speech
const FPT_TTS_ENDPOINT = 'https://api.fpt.ai/hmi/tts/v5';

// So lan thu lai toi da khi cho FPT xu ly xong audio (file chi "co san" sau vai giay ~ 2 phut)
const SO_LAN_THU_LAI_TOI_DA = 20;
// Khoang cach giua 2 lan thu (mili-giay)
const KHOANG_CACH_THU_LAI_MS = 3000;

// Dung de "ngu" (cho) vai giay giua cac lan goi lai
function cho(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class FptTtsProvider implements TtsProvider {
  private readonly logger = new Logger(FptTtsProvider.name);

  constructor(private readonly config: ConfigService) {}

  async synthesize(options: SynthesizeOptions): Promise<SynthesizeResult> {
    const apiKey = this.config.get<string>('FPT_AI_API_KEY');
    if (!apiKey) {
      // Bao loi ro rang ngay tu dau neu quen cau hinh, thay vi de FPT tra ve loi kho hieu
      throw new Error(
        'Thieu bien moi truong FPT_AI_API_KEY - xem huong dan lay API key tai console.fpt.ai',
      );
    }

    // FPT.AI dung ten giong rieng (vd "banmai" = nu, giong Bac), khong giong ten Microsoft
    // Neu AudioService truyen vao ten kieu Microsoft (vi-VN-HoaiMyNeural) thi quy doi sang mac dinh "banmai"
    const voice = this.suyRaTenGiongFpt(options.voiceId);

    this.logger.log(`Dang goi FPT.AI TTS (${options.text.length} ky tu) - giong: ${voice}`);

    // Buoc 1: Gui van ban, nhan ve link "async" (file se san sang sau vai giay)
    const asyncUrl = await this.guiYeuCauTaoGiong(options.text, voice, apiKey);

    // Buoc 2: FPT khong co endpoint kiem tra trang thai rieng, nen phai thu tai file
    // theo link "async" nhieu lan cho toi khi co du lieu (hoac het so lan thu)
    const audioBuffer = await this.choVaTaiFileKhiSan(asyncUrl);

    this.logger.log('Da nhan xong audio tu FPT.AI');

    return {
      audioBuffer,
      mimeType: 'audio/mpeg',
    };
  }

  // Goi API tao giong noi, tra ve URL file se co sau vai giay
  private async guiYeuCauTaoGiong(text: string, voice: string, apiKey: string): Promise<string> {
    // FPT.AI gioi han toi da 5000 ky tu/request - voi truyen dai hon can chia nho va goi nhieu lan
    // (xem ham chiaVanBanDaiThanhDoan trong audio.service.ts)
    if (text.length > 5000) {
      throw new Error('Van ban vuot qua 5000 ky tu cho 1 request FPT.AI TTS - can chia nho truoc');
    }

    const res = await fetch(FPT_TTS_ENDPOINT, {
      method: 'POST',
      headers: {
        api_key: apiKey, // FPT dung header "api_key" (gach duoi), khong phai "Authorization"
        voice, // Ten giong doc, vi du "banmai"
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: text,
    });

    if (!res.ok) {
      const noiDungLoi = await res.text().catch(() => '');
      throw new Error(`FPT.AI TTS tra ve loi HTTP ${res.status}: ${noiDungLoi}`);
    }

    const data = (await res.json()) as { error: number; async?: string; message?: string };
    if (data.error !== 0 || !data.async) {
      throw new Error(`FPT.AI TTS bao loi: ${data.message ?? 'khong ro nguyen nhan'}`);
    }

    return data.async; // Day la URL file mp3 se duoc tao ra sau vai giay
  }

  // Thu tai file nhieu lan (vi FPT xu ly bat dong bo, chua co file ngay luc tra ve link)
  private async choVaTaiFileKhiSan(url: string): Promise<Buffer> {
    for (let lanThu = 1; lanThu <= SO_LAN_THU_LAI_TOI_DA; lanThu++) {
      const res = await fetch(url);
      if (res.ok) {
        const arrayBuffer = await res.arrayBuffer();
        return Buffer.from(arrayBuffer);
      }
      // Chua san sang (thuong tra ve 403/404) -> cho roi thu lai
      this.logger.debug(`File chua san sang (lan ${lanThu}/${SO_LAN_THU_LAI_TOI_DA}), dang cho...`);
      await cho(KHOANG_CACH_THU_LAI_MS);
    }
    throw new Error(
      `FPT.AI khong tra ve file audio sau ${(SO_LAN_THU_LAI_TOI_DA * KHOANG_CACH_THU_LAI_MS) / 1000}s - thu lai sau`,
    );
  }

  // Quy doi ten giong kieu Microsoft (du an dang dung mac dinh) sang ten giong cua FPT.AI
  private suyRaTenGiongFpt(voiceId: string): string {
    // Danh sach giong hop le cua FPT.AI (theo tai lieu docs.fpt.ai)
    const GIONG_HOP_LE_FPT = ['banmai', 'lannhi', 'leminh', 'myan', 'thuminh', 'giahuy', 'linhsan'];
    if (GIONG_HOP_LE_FPT.includes(voiceId)) return voiceId; // Client da truyen dung ten FPT -> dung luon

    // Neu client truyen ten kieu cu (Microsoft), tu dong anh xa sang giong FPT gan nhat
    if (voiceId === 'vi-VN-NamMinhNeural') return 'leminh'; // Giong nam, mien Bac
    return 'banmai'; // Mac dinh: giong nu, mien Bac, tu nhien, phu hop doc truyen
  }
}
