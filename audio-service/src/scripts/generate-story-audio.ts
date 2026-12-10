// Script dong lenh (CLI): tao file audio cho toan bo truyen trong assets/story.txt.
// Chay bang: npm run generate:story
// Khac voi route API (chi danh cho 1 doan van ban ngan), script nay doc ca file truyen
// roi goi thang AudioService - khong can khoi dong HTTP server.
import { NestFactory } from '@nestjs/core';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AppModule } from '../app.module';
import { AudioService } from '../audio/audio.service';

// Duong dan file truyen dau vao va file audio dau ra
const STORY_TEXT_PATH = path.join(process.cwd(), 'assets', 'story.txt');
const OUTPUT_PATH = path.join(process.cwd(), 'storage', 'truyen-mua-thang-gieng.mp3');

// Giong doc: nu, tieng Viet, mien Bac, tu nhien (giong chinh thuc "banmai" cua FPT.AI)
const VOICE_ID = 'banmai';

async function main() {
  console.log('Dang doc noi dung truyen...');
  // Doc toan bo file truyen dang van ban UTF-8
  const raw = await fs.readFile(STORY_TEXT_PATH, 'utf-8');

  // Bo cac dong trong thua, nhung GIU NGUYEN dau cham/dau phay/xuong dong
  // de AI tu ngat nghi dung nhip khi doc
  const text = raw
    .split('\n')
    .map((dong) => dong.trim())
    .filter((dong) => dong.length > 0)
    .join('\n');

  console.log(`Do dai van ban: ${text.length} ky tu`);

  // Tao "application context" cua Nest - giong NestFactory.create() nhung KHONG mo cong HTTP,
  // chi dung de lay cac provider (vi du AudioService) ra su dung truc tiep trong script
  const app = await NestFactory.createApplicationContext(AppModule);
  const audioService = app.get(AudioService); // Lay instance AudioService tu Nest DI container

  console.log(`Dang goi AI (FPT.AI) tao giong doc (${VOICE_ID})... co the mat vai phut voi truyen dai.`);
  const { url, durationEstimateSeconds, cached } = await audioService.generateAudio(text, VOICE_ID);

  console.log(cached ? 'Da co san tu truoc (lay tu cache)' : 'Vua tao moi thanh cong');
  console.log(`- URL cong khai (tren Cloudflare R2): ${url}`);

  // Tai them 1 ban ve may cuc bo cho de nghe thu, ngoai ban da luu tren cloud
  console.log('Dang tai ve may de nghe thu...');
  const res = await fetch(url);
  const arrayBuffer = await res.arrayBuffer();
  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, Buffer.from(arrayBuffer));

  console.log('Hoan tat!');
  console.log(`- File audio (ban cuc bo): ${OUTPUT_PATH}`);
  console.log(`- Thoi luong uoc tinh: ${Math.round(durationEstimateSeconds / 60)} phut`);

  await app.close(); // Dong application context, giup tien trinh Node thoat ra
}

main().catch((loi) => {
  // In loi ra man hinh va thoat voi ma loi khac 0 de biet script that bai
  console.error('Co loi khi tao audio:', loi);
  process.exit(1);
});
