// DTO (Data Transfer Object): mo ta "hinh dang" du lieu ma client phai gui len
// khi goi API tao audio. Dung class-validator de Nest tu dong kiem tra du lieu.
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

// Danh sach giong doc duoc ho tro.
// - 30 giong chinh thuc cua Google Gemini TTS (nha cung cap AI dang dung mac dinh)
// - Giu lai cac giong FPT.AI / Edge cu de tuong thich nguoc, phong khi doi lai provider khac
export const SUPPORTED_VOICES = [
  // ===== Giong chinh thuc cua Google Gemini TTS (dung mac dinh) =====
  'Zephyr',
  'Puck',
  'Charon',
  'Kore', // mac dinh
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

  // ===== (Tuong thich nguoc) giong cua FPT.AI - chi dung neu doi lai FptTtsProvider =====
  'banmai',
  'lannhi',
  'leminh',
  'myan',
  'thuminh',
  'giahuy',
  'linhsan',

  // ===== (Tuong thich nguoc) giong kieu Microsoft Edge - chi dung neu doi lai EdgeTtsProvider =====
  'vi-VN-HoaiMyNeural',
  'vi-VN-NamMinhNeural',
] as const;

export class GenerateAudioDto {
  @IsString() // Phai la kieu chuoi
  @IsNotEmpty() // Khong duoc de trong
  @MaxLength(20000) // Gioi han do dai van ban 1 lan goi, tranh qua tai
  text!: string; // Noi dung chuong truyen can doc

  @IsOptional() // Co the bo trong, se dung gia tri mac dinh
  @IsIn(SUPPORTED_VOICES) // Chi duoc chon 1 trong cac giong da khai bao o tren
  voiceId?: (typeof SUPPORTED_VOICES)[number]; // Ma giong doc, vi du "Kore"
}
