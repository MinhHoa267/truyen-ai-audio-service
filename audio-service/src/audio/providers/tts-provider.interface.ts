// "Hop dong" (interface) chung cho moi nha cung cap AI doc van ban (Text-To-Speech).
// Nho co interface nay, sau nay doi tu Microsoft Edge TTS sang mot dich vu AI khac
// (vi du FPT.AI, ElevenLabs...) chi can viet them 1 class moi implements interface nay,
// khong phai sua AudioService hay AudioController.

// Tham so dau vao khi yeu cau tao giong noi
export interface SynthesizeOptions {
  text: string; // Noi dung van ban can doc
  voiceId: string; // Ma giong doc, vi du "vi-VN-HoaiMyNeural" (nu) hoac "vi-VN-NamMinhNeural" (nam)
  rate?: string; // Toc do doc, vi du "-10%" (cham hon 10%) hoac "+0%" (binh thuong)
  pitch?: string; // Cao do giong doc, vi du "+0Hz"
}

// Ket qua tra ve sau khi tao xong file am thanh
export interface SynthesizeResult {
  audioBuffer: Buffer; // Du lieu nhi phan cua file mp3 (de luu xuong o dia hoac object storage)
  mimeType: string; // Kieu du lieu, vi du "audio/mpeg"
}

// Token dung de Nest biet "tim provider nao" khi mot noi can @Inject(TTS_PROVIDER)
export const TTS_PROVIDER = Symbol('TTS_PROVIDER');

// Moi provider TTS (Edge, FPT.AI, ElevenLabs...) deu phai co ham synthesize() nay
export interface TtsProvider {
  synthesize(options: SynthesizeOptions): Promise<SynthesizeResult>;
}
