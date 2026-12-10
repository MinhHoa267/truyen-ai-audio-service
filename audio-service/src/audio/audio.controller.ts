import { Body, Controller, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { AudioService } from './audio.service';
import { GenerateAudioDto } from './dto/generate-audio.dto';
import { CheckAudioDto } from './dto/check-audio.dto';
import { GenerateBatchDto } from './dto/generate-batch.dto';

@Controller('audio')
export class AudioController {
  constructor(private readonly audioService: AudioService) {}

  @Post('generate')
  async generate(@Body() dto: GenerateAudioDto) {
    const result = await this.audioService.generateAudio(dto.text, dto.voiceId);
    return {
      url: result.url,
      cached: result.cached,
      durationEstimateSeconds: result.durationEstimateSeconds,
      sizeBytes: result.sizeBytes,
    };
  }

  // POST /audio/check - READ-ONLY cache lookup, safe for regular members (never calls Gemini)
  @Post('check')
  @HttpCode(200)
  async check(@Body() dto: CheckAudioDto) {
    const result = await this.audioService.checkCache(dto.text, dto.voiceId);
    if (!result) {
      throw new NotFoundException('No audio exists yet for this voice');
    }
    return result;
  }

  // POST /audio/generate-batch - silently pre-generate several chapters in the
  // background (used to pre-generate the next chapters of a story so listeners
  // never have to wait). Responds immediately with 202 Accepted; the actual
  // generation keeps running after the response is sent.
  @Post('generate-batch')
  @HttpCode(202)
  generateBatch(@Body() dto: GenerateBatchDto) {
    // Intentionally not awaited: this is a long-running Nest process (not a
    // serverless function), so it's safe to keep working after replying.
    void this.audioService.generateBatchInBackground(dto.items);
    return { queued: dto.items.length };
  }
}
