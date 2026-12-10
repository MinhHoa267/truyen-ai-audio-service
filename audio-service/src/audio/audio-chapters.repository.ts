// Repository: the only class in the app allowed to write SQL against the
// audio_chapters table. AudioService goes through this layer rather than
// writing SQL directly, so the storage/DB details can change later without
// touching business logic.
import { Inject, Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';

// One row of the audio_chapters table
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

  // Computes the SHA-256 hash of (voice + text), used as the unique cache key
  computeTextHash(text: string, voice: string): string {
    return crypto.createHash('sha256').update(`${voice}::${text}`).digest('hex');
  }

  // Finds an existing row for (text_hash, voice) — if found, this audio was already generated before
  async findByHash(textHash: string, voice: string): Promise<AudioChapterRow | null> {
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

  // Saves a newly generated audio record
  async save(input: {
    textHash: string;
    voice: string;
    provider: string;
    storageKey: string;
    publicUrl: string;
    durationSeconds: number;
    sizeBytes: number;
  }): Promise<AudioChapterRow> {
    // Generate the UUID application-side (not Postgres's gen_random_uuid()) so we
    // don't need to enable the pgcrypto extension on the Neon database
    const id = crypto.randomUUID();
    const { rows } = await this.pool.query(
      `INSERT INTO audio_chapters
         (id, text_hash, voice, provider, storage_key, public_url, duration_seconds, size_bytes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ready')
       -- Rare race: two requests creating the same (hash, voice) pair at once
       -- keep the existing row instead of erroring out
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
