// Module Audio: goi (bundle) Controller + Service + cac Provider lien quan toi chuc nang
// tao audio bang AI lai thanh 1 khoi, de AppModule chi can import 1 lan.
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AudioController } from './audio.controller';
import { AudioService } from './audio.service';
import { AudioChaptersRepository } from './audio-chapters.repository';
import { FptTtsProvider } from './providers/fpt-tts.provider';
import { EdgeTtsProvider } from './providers/edge-tts.provider';
import { GeminiTtsProvider } from './providers/gemini-tts.provider';
import { TTS_PROVIDER } from './providers/tts-provider.interface';
import { R2StorageProvider } from '../storage/r2-storage.provider';
import { LocalDiskStorageProvider } from '../storage/local-disk-storage.provider';
import { STORAGE_PROVIDER } from '../storage/storage-provider.interface';

@Module({
  controllers: [AudioController], // Khai bao (các) controller cua module nay
  providers: [
    AudioService, // Dang ky AudioService de co the "tiem" vao Controller
    AudioChaptersRepository, // Dang ky repository thao tac bang audio_chapters
    FptTtsProvider, // Van dang ky de sau nay de doi lai FPT.AI (neu da kich hoat duoc san pham), nhung KHONG dung mac dinh
    EdgeTtsProvider, // Van dang ky (phuong an du phong khong can API key), nhung KHONG dung mac dinh
    GeminiTtsProvider, // Provider mac dinh hien tai: Google Gemini API (Speech generation) - mot API AI CHINH THUC, co tai lieu
    R2StorageProvider,
    LocalDiskStorageProvider,
    {
      // Dang ky: "khi ai do yeu cau TTS_PROVIDER, hay dua cho ho mot GeminiTtsProvider"
      // Day la noi DUY NHAT trong toan bo du an can sua neu muon doi nha cung cap AI doc
      // (vi du doi lai FptTtsProvider hoac EdgeTtsProvider) - khong can sua AudioService hay AudioController
      provide: TTS_PROVIDER,
      useClass: GeminiTtsProvider,
    },
    {
      // Dang ky noi luu tru: mac dinh dung Cloudflare R2 (that su luu tren cloud).
      // Neu chua kip tao tai khoan R2 (bien STORAGE_DRIVER=local trong .env), tam thoi
      // chuyen sang luu o dia cuc bo de van chay thu duoc toan bo luong end-to-end.
      provide: STORAGE_PROVIDER,
      useFactory: (config: ConfigService, r2: R2StorageProvider, local: LocalDiskStorageProvider) => {
        const driver = config.get<string>('STORAGE_DRIVER') ?? 'local';
        return driver === 'local' ? local : r2;
      },
      inject: [ConfigService, R2StorageProvider, LocalDiskStorageProvider],
    },
  ],
  exports: [AudioService], // Cho phep module khac (vd script CLI) dung lai AudioService
})
export class AudioModule {}
