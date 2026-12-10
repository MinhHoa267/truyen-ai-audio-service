// Repository: lop duy nhat trong app duoc phep viet cau SQL lien quan toi bang audio_chapters.
// AudioService goi qua lop nay, khong tu viet SQL truc tiep - de de thay doi CSDL sau nay neu can.
import { Inject, Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';

// 1 dong du lieu trong bang audio_chapters
export interface AudioChapterRow {
  id: string;
  textHash: string;
  voice: string;
  provider: string;
  storageKey: string;
  publicUrl: string;
  durationSeconds: number | null;
  sizeBytes: number | null;
  status: 'ready' | 'failed';
  createdAt: Date;
}

@Injectable()
export class AudioChaptersRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  // Tinh ma bam SHA-256 cua (giong doc + van ban), dung lam "chia khoa cache" duy nhat
  computeTextHash(text: string, voice: string): string {
    return crypto.createHash('sha256').update(`${voice}::${text}`).digest('hex');
  }

  // Tim ban ghi da ton tai theo cap (text_hash, voice) - neu co nghia la audio nay da duoc tao truoc do
  async timTheoHash(textHash: string, voice: string): Promise<AudioChapterRow | null> {
    const { rows } = await this.pool.query(
      `SELECT id, text_hash AS "textHash", voice, provider, storage_key AS "storageKey",
              public_url AS "publicUrl", duration_seconds AS "durationSeconds",
              size_bytes AS "sizeBytes", status, created_at AS "createdAt"
       FROM audio_chapters
       WHERE text_hash = $1 AND voice = $2 AND status = 'ready'
       LIMIT 1`,
      [textHash, voice],
    );
    return (rows[0] as AudioChapterRow) ?? null;
  }

  // Luu lai 1 ban ghi audio moi vua tao xong
  async luu(input: {
    textHash: string;
    voice: string;
    provider: string;
    storageKey: string;
    publicUrl: string;
    durationSeconds: number;
    sizeBytes: number;
  }): Promise<AudioChapterRow> {
    // Tu sinh UUID phia ung dung (khong dung gen_random_uuid() cua Postgres de khong phai
    // bat buoc cai them extension pgcrypto tren CSDL Neon)
    const id = crypto.randomUUID();
    const { rows } = await this.pool.query(
      `INSERT INTO audio_chapters
         (id, text_hash, voice, provider, storage_key, public_url, duration_seconds, size_bytes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ready')
       -- Neu truong hop hiem gap: 2 request cung luc tao cung 1 cap (hash, voice)
       -- thi giu ban ghi co san, khong tao trung
       ON CONFLICT (text_hash, voice) DO UPDATE SET public_url = EXCLUDED.public_url
       RETURNING id, text_hash AS "textHash", voice, provider, storage_key AS "storageKey",
                 public_url AS "publicUrl", duration_seconds AS "durationSeconds",
                 size_bytes AS "sizeBytes", status, created_at AS "createdAt"`,
      [
        id,
        input.textHash,
        input.voice,
        input.provider,
        input.storageKey,
        input.publicUrl,
        input.durationSeconds,
        input.sizeBytes,
      ],
    );
    return rows[0] as AudioChapterRow;
  }
}
