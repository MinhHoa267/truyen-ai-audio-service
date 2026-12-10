// Concrete storage backend: Cloudflare R2 (an S3-compatible object storage
// service with no egress/bandwidth fees, and a free 10 GB/month tier).
// R2 is fully S3-compatible, so we simply reuse the official AWS SDK and
// point its "endpoint" at Cloudflare instead of AWS.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config'; // Reads environment variables (.env)
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'; // Standard S3-compatible client
import {
  StorageProvider,
  UploadOptions,
  UploadResult,
} from './storage-provider.interface';

@Injectable()
export class R2StorageProvider implements StorageProvider {
  private readonly logger = new Logger(R2StorageProvider.name);
  private readonly s3: S3Client; // Client connected to R2
  private readonly bucketName: string;
  private readonly publicBaseUrl: string; // Base URL for reading files publicly (e.g. via a CDN domain)

  constructor(private readonly config: ConfigService) {
    const accountId = this.config.get<string>('R2_ACCOUNT_ID');
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY');
    this.bucketName = this.config.get<string>('R2_BUCKET_NAME') ?? 'truyen-ai-audio';
    this.publicBaseUrl = this.config.get<string>('R2_PUBLIC_BASE_URL') ?? '';

    // Create an S3Client but point its endpoint at Cloudflare R2 (same pattern for every R2 account)
    this.s3 = new S3Client({
      region: 'auto', // R2 has no real "region" concept, but the SDK requires a value
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: accessKeyId ?? '', secretAccessKey: secretAccessKey ?? '' },
    });
  }

  // Upload the file to the R2 bucket and return its public URL
  async upload({ key, body, contentType }: UploadOptions): Promise<UploadResult> {
    this.logger.log(`Uploading to R2: ${key} (${body.length} bytes)`);

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );

    // Build the public URL: R2_PUBLIC_BASE_URL is the domain you attached to the bucket
    // (e.g. a free r2.dev subdomain, or your own domain through Cloudflare)
    const publicUrl = `${this.publicBaseUrl.replace(/\/$/, '')}/${key}`;

    return {
      storageKey: key,
      publicUrl,
      sizeBytes: body.length,
    };
  }
}
