// DTO cho POST /audio/check - CHI DOC cache, KHONG goi AI, dung cho MEMBER tra cuu audio da co san.
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CheckAudioDto {
  @IsString()
  @IsNotEmpty()
  text!: string;

  @IsOptional()
  @IsString()
  voiceId?: string;
}