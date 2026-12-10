// Provider goi Gemini API (Speech generation) bang cach SHELL RA LENH curl.exe that su,
// thay vi tu goi fetch()/SDK trong Node.js.
//
// LY DO: tren may cua nguoi dung, goi truc tiep bang fetch() hoac SDK @google/genai deu bi
// loi "401 ACCESS_TOKEN_TYPE_UNSUPPORTED" - nhung CHINH XAC cung mot API key + model, khi
// goi bang curl.exe (dong lenh) thi THANH CONG va tra ve audio binh thuong. Dieu nay cho thay
// co phan mem/mang trung gian tren may (antivirus, VPN, proxy...) can thiep vao request cua
// Node.js nhung khong can thiep vao curl.exe. Giai phap: de Node.js "nho" curl.exe goi ho.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  SynthesizeOptions,
  SynthesizeResult,
  TtsProvider,
} from './tts-provider.interface';

const execFileAsync = promisify(execFile);

// Model TTS chinh thuc cua Gemini (xem ai.google.dev/gemini-api/docs/speech-generation)
const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent`;

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: { data?: string; mimeType?: string };
      }>;
    };
  }>;
  error?: { message?: string };
}

// Gemini tra ve PCM tho (khong co header WAV) -> tu dung header truoc khi luu file
function pcmSangWav(pcmData: Buffer, sampleRate: number, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const dataSize = pcmData.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmData]);
}

function laySampleRateTuMimeType(mimeType: string | undefined): number {
  const match = mimeType ? /rate=(\d+)/.exec(mimeType) : null;
  return match ? parseInt(match[1], 10) : 24000;
}

@Injectable()
export class GeminiTtsProvider implements TtsProvider {
  private readonly logger = new Logger(GeminiTtsProvider.name);

  constructor(private readonly config: ConfigService) {}

  async synthesize(options: SynthesizeOptions): Promise<SynthesizeResult> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new Error(
        'Thieu bien moi truong GEMINI_API_KEY - lay API key mien phi tai https://aistudio.google.com/apikey',
      );
    }

    this.logger.log(`Dang goi Gemini TTS qua curl.exe (${options.text.length} ky tu) - giong: ${options.voiceId}`);

    // Ghi body JSON ra file tam, tranh loi escape dau ngoac kep khi truyen qua dong lenh
    const tempFile = path.join(os.tmpdir(), `gemini-tts-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    const body = {
      contents: [{ parts: [{ text: options.text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: options.voiceId } },
        },
      },
    };
    await fs.writeFile(tempFile, JSON.stringify(body), 'utf-8');

    let stdout: string;
    try {
      const ketQua = await execFileAsync(
        'curl',
        [
          '-s', // khong in thanh tien trinh, chi in ket qua JSON
          '-X', 'POST',
          GEMINI_ENDPOINT,
          '-H', 'Content-Type: application/json',
          '-H', `X-goog-api-key: ${apiKey}`,
          '-d', `@${tempFile}`,
        ],
        { maxBuffer: 100 * 1024 * 1024 }, // audio ma hoa base64 co the kha lon
      );
      stdout = ketQua.stdout;
    } catch (err) {
      const chiTiet = err instanceof Error ? err.message : String(err);
      throw new Error(`Goi curl.exe toi Gemini TTS that bai: ${chiTiet}`);
    } finally {
      await fs.unlink(tempFile).catch(() => {});
    }

    let data: GeminiGenerateContentResponse;
    try {
      data = JSON.parse(stdout);
    } catch {
      throw new Error(`Gemini TTS tra ve du lieu khong phai JSON hop le: ${stdout.slice(0, 500)}`);
    }

    const inlineData = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) {
      throw new Error(
        `Gemini TTS khong tra ve audio: ${data.error?.message ?? JSON.stringify(data).slice(0, 500)}`,
      );
    }

    this.logger.log('Da nhan xong audio tu Gemini TTS');

    const pcmBuffer = Buffer.from(inlineData.data, 'base64');
    const sampleRate = laySampleRateTuMimeType(inlineData.mimeType);

    return {
      audioBuffer: pcmSangWav(pcmBuffer, sampleRate),
      mimeType: 'audio/wav',
    };
  }
}