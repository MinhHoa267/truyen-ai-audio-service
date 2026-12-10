// Diem khoi dong (entry point) cua audio-service
import { NestFactory } from '@nestjs/core'; // Ham tao ung dung NestJS
import { ValidationPipe } from '@nestjs/common'; // Pipe tu dong kiem tra DTO (class-validator)
import type { NestExpressApplication } from '@nestjs/platform-express'; // Kieu app ho tro static file (Express)
import * as path from 'node:path';
import { AppModule } from './app.module'; // Module goc, gom tat ca cac module con

async function bootstrap() {
  // Tao ung dung Nest tu AppModule (giong nhu "app" trong Express)
  // Ep kieu NestExpressApplication de co the dung useStaticAssets() ben duoi
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Cho phep goi API tu domain khac (vd: frontend Next.js o port 3000)
  app.enableCors();

  // Phuc vu tinh thu muc storage/public tai duong dan /files
  // (CHI dung khi chon LocalDiskStorageProvider lam noi luu audio - xem storage/local-disk-storage.provider.ts.
  // Khi dung that Cloudflare R2, file duoc phuc vu truc tiep tu R2/CDN, khong can dong nay)
  app.useStaticAssets(path.join(process.cwd(), 'storage', 'public'), {
    prefix: '/files/',
  });

  // Bat kiem tra du lieu dau vao toan cuc theo cac DTO (vd GenerateAudioDto)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Tu dong loai bo field la khong khai bao trong DTO (chong mass assignment)
      forbidNonWhitelisted: true, // Neu client gui field la -> bao loi 400 luon, thay vi am tham bo qua
      transform: true, // Tu dong chuyen du lieu JSON tho sang dung kieu cua DTO
    }),
  );

  // Lang nghe o cong lay tu bien moi truong PORT, mac dinh 3001
  // (3001 de khong trung voi backend Next.js dang chay o 3000)
  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  // In ra console de biet service da chay
  console.log(`Audio service (NestJS) dang chay tai http://localhost:${port}`);
}

bootstrap();
