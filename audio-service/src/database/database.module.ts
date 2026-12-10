// Module Database: tao 1 "Pool" ket noi Postgres (cung mot CSDL Neon ma backend Next.js dang dung)
// dung chung cho toan bo audio-service, thay vi moi noi tu mo ket noi rieng.
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';

// Token de Nest biet "tim Pool Postgres nao" khi can @Inject(PG_POOL)
export const PG_POOL = Symbol('PG_POOL');

@Global() // Danh dau Global: moi module khac dung duoc PG_POOL ma khong can import lai DatabaseModule
@Module({
  providers: [
    {
      provide: PG_POOL,
      // useFactory: tu tao doi tuong Pool dua tren bien moi truong DATABASE_URL
      useFactory: (config: ConfigService) => {
        const connectionString = config.get<string>('DATABASE_URL');
        if (!connectionString) {
          throw new Error(
            'Thieu bien moi truong DATABASE_URL - can trỏ tới CÙNG CSDL Postgres (Neon) ma backend Next.js dang dung',
          );
        }
        return new Pool({ connectionString });
      },
      inject: [ConfigService],
    },
  ],
  exports: [PG_POOL], // Cho phep module khac (vd AudioModule) dung lai Pool nay
})
export class DatabaseModule {}
