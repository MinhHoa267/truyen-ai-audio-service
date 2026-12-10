import { Body, Controller, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { AudioService } from './audio.service';
import { GenerateAudioDto } from './dto/generate-audio.dto';
import { CheckAudioDto } from './dto/check-audio.dto';

@Controller('audio')
export class AudioController {
  constructor(private readonly audioService: AudioService) {}

  @Post('generate')
  async generate(@Body() dto: GenerateAudioDto) {
    const ketQua = await this.audioService.generateAudio(dto.text, dto.voiceId);
    return {
      url: ketQua.url,
      cached: ketQua.cached,
      durationEstimateSeconds: ketQua.durationEstimateSeconds,
      sizeBytes: ketQua.sizeBytes,
    };
  }

  // POST /audio/check - CHI DOC cache, an toan cho MEMBER (khong bao gio goi Gemini)
  @Post('check')
  @HttpCode(200)
  async check(@Body() dto: CheckAudioDto) {
    const ketQua = await this.audioService.kiemTraCache(dto.text, dto.voiceId);
    if (!ketQua) {
      throw new NotFoundException('Chưa có audio cho giọng đọc này');
    }
    return ketQua;
  }
}