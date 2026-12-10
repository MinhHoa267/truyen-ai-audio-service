// Common contract for any place that can store a generated audio file
// (Cloudflare R2, AWS S3, local disk...). Swapping storage backends only
// means writing a new class that implements this interface — AudioService
// never needs to change.

// Input when we need to persist one audio file
export interface UploadOptions {
  key: string; // Object key / relative path, e.g. "audio/<hash>.mp3"
  body: Buffer; // Binary content to store
  contentType: string; // MIME type, e.g. "audio/mpeg"
}

// Result returned once the upload has finished
export interface UploadResult {
  storageKey: string; // Key actually stored (useful for later lookups/deletes)
  publicUrl: string; // Public URL the browser/app can stream or download directly
  sizeBytes: number; // Size of the stored file, in bytes
}

// Token used by Nest's DI container: `@Inject(STORAGE_PROVIDER)`
export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

// Every storage backend (R2, S3, local disk...) must implement upload()
export interface StorageProvider {
  upload(options: UploadOptions): Promise<UploadResult>;
}
