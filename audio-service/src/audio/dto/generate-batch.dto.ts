// DTO for POST /audio/generate-batch — used to silently pre-generate audio
// for several chapters at once in the background (see StoryVerse's
// "auto pre-generate upcoming chapters" feature). Each item is validated the
// same way as a single GenerateAudioDto.
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { GenerateAudioDto } from './generate-audio.dto';

export class GenerateBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50) // Safety cap: never queue an unbounded number of chapters in one call
  @ValidateNested({ each: true })
  @Type(() => GenerateAudioDto)
  items!: GenerateAudioDto[];
}
