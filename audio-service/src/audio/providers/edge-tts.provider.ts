// Mot "provider" cu the: dung Microsoft Edge Neural TTS (qua thu vien msedge-tts).
// Day la dich vu MIEN PHI, KHONG can dang ky tai khoan, va KHONG PHAI cua Google.
import { Injectable, Logger } from '@nestjs/common'; // Decorator + cong cu ghi log cua Nest
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'; // Thu vien goi Microsoft Edge TTS
import {
  SynthesizeOptions,
  SynthesizeResult,
  TtsProvider,
} from './tts-provider.interface'; // "Hop dong" ma class nay phai tuan theo

@Injectable() // Danh dau de Nest co the "tiem" (inject) class nay vao noi khac
export class EdgeTtsProvider implements TtsProvider {
  // Logger co gan ten class, giup phan biet log tu dau khi app co nhieu provider
  private readonly logger = new Logger(EdgeTtsProvider.name);

  // Ham chinh: nhan van ban + tuy chon giong doc, tra ve file am thanh dang Buffer
  async synthesize(options: SynthesizeOptions): Promise<SynthesizeResult> {
    const { text, voiceId, rate = '-8%', pitch = '+0Hz' } = options; // Gia tri mac dinh neu khong truyen rate/pitch
    this.logger.log(`Dang tao giong noi (${text.length} ky tu) - giong: ${voiceId}`);

    // Tao mot ket noi moi toi Microsoft Edge TTS
    const tts = new MsEdgeTTS();

    // Thiet lap giong doc va dinh dang file dau ra (mp3, 24kHz, 48kbit - chat luong du nghe tot)
    await tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    // Goi API tao giong noi tu luong (stream), roi gom het du lieu lai thanh 1 Buffer duy nhat
    const { audioStream } = tts.toStream(text, { rate, pitch });

    const chunks: Buffer[] = []; // Noi chua tung phan du lieu nho (chunk) nhan duoc tu stream
    for await (const chunk of audioStream) {
      // Gom tung chunk vao mang, ep kieu ve Buffer de chac chan dung dinh dang nhi phan
      chunks.push(Buffer.from(chunk));
    }

    tts.close(); // Dong ket noi sau khi da nhan du lieu xong, tranh ro ri ket noi
    this.logger.log('Da tao xong file am thanh');

    return {
      audioBuffer: Buffer.concat(chunks), // Noi tat ca chunk lai thanh 1 file mp3 hoan chinh
      mimeType: 'audio/mpeg', // Kieu MIME chuan cua file mp3
    };
  }
}
