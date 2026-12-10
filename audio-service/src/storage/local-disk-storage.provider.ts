// Fallback storage provider: writes the file to local disk and serves it
// back over plain HTTP static files (see main.ts's useStaticAssets()).
// Use this while a Cloudflare R2 account isn't set up yet, so the whole
// end-to-end flow can still be exercised. NOT meant for real production use
// (the file is lost whenever the server/container is redeployed or restarted).
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  StorageProvider,
  UploadOptions,
  UploadResult,
} from './storage-provider.interface';

@Injectable()
export class LocalDiskStorageProvider implements StorageProvider {
  private readonly logger = new Logger(LocalDiskStorageProvider.name);

  constructor(private readonly config: ConfigService) {}

  async upload({ key, body }: UploadOptions): Promise<UploadResult> {
    // Public root folder served statically by ServeStaticModule-style setup in main.ts
    const diskPath = path.join(process.cwd(), 'storage', 'public', key);
    await fs.mkdir(path.dirname(diskPath), { recursive: true });
    await fs.writeFile(diskPath, body);
    this.logger.log(`Saved to local disk: ${diskPath} (not real cloud storage yet)`);

    const port = this.config.get<string>('PORT') ?? '3001';
    const baseUrl = this.config.get<string>('LOCAL_PUBLIC_BASE_URL') ?? `http://localhost:${port}/files`;

    return {
      storageKey: key,
      publicUrl: `${baseUrl.replace(/\/$/, '')}/${key}`,
      sizeBytes: body.length,
    };
  }
}
