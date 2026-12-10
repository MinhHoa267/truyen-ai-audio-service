// DTO (Data Transfer Object): describes the exact shape of data the client
// must send when requesting audio generation. Uses class-validator so Nest
// validates the payload automatically before it reaches the controller.
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

// Supported voice IDs.
// - The 30 official Google Gemini TTS voices (the AI provider currently used by default)
// - Legacy FPT.AI / Edge voice names kept for backward compatibility, in case the
//   provider is switched back later
export const SUPPORTED_VOICES = [
  // ===== Official Google Gemini TTS voices (used by default) =====
  'Zephyr',
  'Puck',
  'Charon',
  'Kore', // default
  'Fenrir',
  'Leda',
  'Orus',
  'Aoede',
  'Callirrhoe',
  'Autonoe',
  'Enceladus',
  'Iapetus',
  'Umbriel',
  'Algieba',
  'Despina',
  'Erinome',
  'Algenib',
  'Rasalgethi',
  'Laomedeia',
  'Achernar',
  'Alnilam',
  'Schedar',
  'Gacrux',
  'Pulcherrima',
  'Achird',
  'Zubenelgenubi',
  'Vindemiatrix',
  'Sadachbia',
  'Sadaltager',
  'Sulafat',

  // ===== (Backward compatibility) FPT.AI voices - only used if switched back to FptTtsProvider =====
  'banmai',
  'lannhi',
  'leminh',
  'myan',
  'thuminh',
  'giahuy',
  'linhsan',

  // ===== (Backward compatibility) Microsoft Edge-style voices - only if switched back to EdgeTtsProvider =====
  'vi-VN-HoaiMyNeural',
  'vi-VN-NamMinhNeural',
] as const;

export class GenerateAudioDto {
  @IsString() // Must be a string
  @IsNotEmpty() // Must not be empty
  @MaxLength(20000) // Caps text length per call to avoid overload
  text!: string; // The chapter text to read aloud

  @IsOptional() // May be omitted, falls back to the default voice
  @IsIn(SUPPORTED_VOICES) // Must be one of the declared voices above
  voiceId?: (typeof SUPPORTED_VOICES)[number]; // Voice ID, e.g. "Kore"
}
