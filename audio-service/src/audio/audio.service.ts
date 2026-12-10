// Service layer: holds the business logic for audio generation.
// The service knows nothing about HTTP (request/response) — it only takes
// data, processes it, and returns a result.
//
// Flow (from the moment it's called to the moment it returns):
//   1. Compute a "cache key" (hash of text + voice)
//   2. Look it up in the audio_chapters table (Postgres) — if found, return the existing URL
//   3. Not found -> call the real AI provider (Gemini) to synthesize an mp3
//   4. Upload the mp3 to object storage (Cloudflare R2 or local disk) -> get back a public URL
//   5. Save the metadata (NOT the binary file) to Postgres -> return the URL to the caller
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  STORAGE_PROVIDER,
  StorageProvider,
} from '../storage/storage-provider.interface';
import { AudioChaptersRepository } from './audio-chapters.repository';
import { TTS_PROVIDER, TtsProvider } from './providers/tts-provider.interface';
import { GenerateAudioDto } from './dto/generate-audio.dto';

// Default voice: Vietnamese, northern accent, natural (the "official" Gemini voice we picked)
const DEFAULT_VOICE = 'Kore';
// Name of the AI provider currently used — recorded in the DB so we know who generated each file
const PROVIDER_NAME = 'gemini';
// Most TTS providers cap requests at ~5000 characters/request — longer text must be chunked
const MAX_CHARS_PER_CHUNK = 4500; // Leaves a safety margin below the 5000-char limit

// Result returned to the Controller once an audio file has been generated (or served from cache)
export interface GenerateAudioResult {
  url: string; // Public URL to stream/download directly (on R2, or local disk in dev)
  cached: boolean; // true = served from cache (already generated before), false = freshly generated
  durationEstimateSeconds: number; // Estimated duration (seconds), shown to the user
  sizeBytes: number; // File size (bytes)
}

@Injectable()
export class AudioService {
  private readonly logger = new Logger(AudioService.name);

  constructor(
    // Inject the TTS provider by the TTS_PROVIDER token — currently GeminiTtsProvider,
    // but it can be swapped for another one (e.g. ElevenLabs) without touching this file
    @Inject(TTS_PROVIDER) private readonly ttsProvider: TtsProvider,
    // Inject the storage provider by the STORAGE_PROVIDER token — currently R2StorageProvider
    @Inject(STORAGE_PROVIDER) private readonly storageProvider: StorageProvider,
    // Repository for the audio_chapters table in Postgres
    private readonly audioChapters: AudioChaptersRepository,
  ) {}

  // Generates (or returns from cache) the audio for one piece of text
  async generateAudio(text: string, voiceId: string = DEFAULT_VOICE): Promise<GenerateAudioResult> {
    const textHash = this.audioChapters.computeTextHash(text, voiceId);

    // Step 1: check Postgres to see whether this (text, voice) pair was already generated
    const existing = await this.audioChapters.findByHash(textHash, voiceId);
    if (existing) {
      this.logger.log(`Cache hit (text_hash=${textHash.slice(0, 8)}...) -> returning existing URL`);
      return {
        url: existing.publicUrl,
        cached: true,
        durationEstimateSeconds: existing.durationSeconds ?? this.estimateDurationSeconds(text),
        sizeBytes: existing.sizeBytes ?? 0,
      };
    }

    // Step 2: not cached -> call the real AI provider to generate new audio
    this.logger.log(`Cache miss -> calling AI provider (${PROVIDER_NAME}) to generate new audio`);

    // Long text gets chunked into smaller pieces, synthesized one by one, then concatenated
    const chunks = this.splitLongText(text);
    this.logger.log(`Text split into ${chunks.length} chunk(s) for the AI provider`);

    const chunkBuffers: Buffer[] = [];
    let mimeType = 'audio/mpeg';
    for (const [index, chunk] of chunks.entries()) {
      this.logger.log(`Generating chunk ${index + 1}/${chunks.length} (${chunk.length} chars)...`);
      const chunkResult = await this.ttsProvider.synthesize({ text: chunk, voiceId });
      chunkBuffers.push(chunkResult.audioBuffer);
      mimeType = chunkResult.mimeType;
    }
    // Concatenate the small mp3 chunks into a single file (plain byte concat — fine for
    // consecutive chunks of the same format/bitrate, no need for a separate ffmpeg step)
    const audioBuffer = Buffer.concat(chunkBuffers);

    // Step 3: upload the file to storage (Cloudflare R2, or local disk in dev)
    const storageKey = `audio/${textHash}.mp3`;
    const uploadResult = await this.storageProvider.upload({
      key: storageKey,
      body: audioBuffer,
      contentType: mimeType,
    });

    const durationEstimateSeconds = this.estimateDurationSeconds(text);

    // Step 4: save the metadata to Postgres (audio_chapters table) - NOT the binary data
    await this.audioChapters.save({
      textHash,
      voice: voiceId,
      provider: PROVIDER_NAME,
      storageKey: uploadResult.storageKey,
      publicUrl: uploadResult.publicUrl,
      durationSeconds: durationEstimateSeconds,
      sizeBytes: uploadResult.sizeBytes,
    });

    return {
      url: uploadResult.publicUrl,
      cached: false,
      durationEstimateSeconds,
      sizeBytes: uploadResult.sizeBytes,
    };
  }

  // READ-ONLY cache lookup - does NOT call the AI provider, costs nothing. Used by
  // regular members to check for audio that already exists.
  async checkCache(text: string, voiceId: string = DEFAULT_VOICE) {
    const textHash = this.audioChapters.computeTextHash(text, voiceId);
    const existing = await this.audioChapters.findByHash(textHash, voiceId);
    if (!existing) return null;
    return {
      url: existing.publicUrl,
      durationEstimateSeconds: existing.durationSeconds ?? this.estimateDurationSeconds(text),
      sizeBytes: existing.sizeBytes ?? 0,
    };
  }

  // Silently generates audio for a batch of chapters, one after another (sequential,
  // not parallel, to stay within the AI provider's rate limits). Used to pre-generate
  // upcoming chapters in the background while a listener is still on an earlier one.
  // Failures are logged and skipped — one bad chapter must not stop the rest of the batch.
  async generateBatchInBackground(items: GenerateAudioDto[]): Promise<void> {
    this.logger.log(`Starting background batch generation for ${items.length} chapter(s)`);
    for (const [index, item] of items.entries()) {
      try {
        const result = await this.generateAudio(item.text, item.voiceId);
        this.logger.log(
          `Batch item ${index + 1}/${items.length} done (cached=${result.cached})`,
        );
      } catch (e) {
        this.logger.warn(`Batch item ${index + 1}/${items.length} failed: ${(e as Error).message}`);
      }
    }
    this.logger.log('Background batch generation finished');
  }

  // Estimates reading duration (seconds) from word count, shown to the user before
  // they start listening (145 words/minute is the average pace of our AI narration voice)
  private estimateDurationSeconds(text: string): number {
    const wordCount = text.trim().split(/\s+/).length;
    const wordsPerMinute = 145;
    return Math.round((wordCount / wordsPerMinute) * 60);
  }

  // Splits a long text into chunks (<= MAX_CHARS_PER_CHUNK chars each), preferring to
  // cut at a blank line or sentence boundary so sentences aren't split mid-way
  private splitLongText(text: string): string[] {
    if (text.length <= MAX_CHARS_PER_CHUNK) return [text]; // Short text -> no need to split

    const chunks: string[] = [];
    let remaining = text;

    while (remaining.length > MAX_CHARS_PER_CHUNK) {
      // Find the best cut point within the limit: prefer a blank line, then a line break, then a sentence end
      const window = remaining.slice(0, MAX_CHARS_PER_CHUNK);
      let cutAt =
        window.lastIndexOf('\n\n') > 0
          ? window.lastIndexOf('\n\n')
          : window.lastIndexOf('\n') > 0
            ? window.lastIndexOf('\n')
            : window.lastIndexOf('. ') > 0
              ? window.lastIndexOf('. ') + 1 // +1 to keep the period with the earlier chunk
              : -1;

      // No reasonable cut point found -> cut hard at the limit (very rare case)
      if (cutAt <= 0) cutAt = MAX_CHARS_PER_CHUNK;

      chunks.push(remaining.slice(0, cutAt).trim());
      remaining = remaining.slice(cutAt).trim();
    }
    if (remaining.length > 0) chunks.push(remaining);

    return chunks;
  }
}
