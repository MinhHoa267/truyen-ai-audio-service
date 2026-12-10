// DTO for POST /audio/check - READ-ONLY cache lookup, never calls the AI
// provider. Used by regular members to find audio that already exists.
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CheckAudioDto {
  @IsString()
  @IsNotEmpty()
  text!: string;

  @IsOptional()
  @IsString()
  voiceId?: string;
}
