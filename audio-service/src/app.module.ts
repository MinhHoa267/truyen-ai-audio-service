// Module goc (root module) cua ung dung NestJS
import { Module } from '@nestjs/common'; // Decorator danh dau day la 1 Module
import { ConfigModule } from '@nestjs/config'; // Module doc file .env
import { AudioModule } from './audio/audio.module'; // Module chua chuc nang tao audio
import { DatabaseModule } from './database/database.module'; // Module ket noi Postgres (Neon) dung chung

@Module({
  imports: [
    // Doc file .env mot lan duy nhat, dung o moi noi trong app qua ConfigService
    ConfigModule.forRoot({
      isGlobal: true, // true = khong can import ConfigModule lai o tung module con
    }),
    DatabaseModule, // Ket noi Postgres (CUNG mot CSDL Neon ma backend Next.js dang dung)
    AudioModule, // Gan module Audio vao ung dung
  ],
})
export class AppModule {}
