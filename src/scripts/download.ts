import { resolve } from 'node:path';
import { downloadYouTubeVideo } from '../lib/download';

const PUBLIC_DIR = resolve(__dirname, '../../public');

async function main() {
  const [url, filename = 'source.mp4'] = process.argv.slice(2);

  if (!url) {
    console.error('Usage: tsx src/scripts/download.ts <youtube-url> [output-filename]');
    console.error('Example: tsx src/scripts/download.ts https://youtu.be/dQw4w9WgXcQ source.mp4');
    process.exit(1);
  }

  const outputPath = resolve(PUBLIC_DIR, filename);
  console.log(`[download] ${url} -> ${outputPath}`);

  try {
    const { outputPath: saved } = await downloadYouTubeVideo(url, outputPath, {
      overwrite: process.env.OVERWRITE === '1',
    });
    console.log(`[download] done: ${saved}`);
    console.log(`[download] examples/sample-clip-script.json の sourceVideo を "${filename}" にしてから`);
    console.log(`[download] npm run render を実行してください。`);
  } catch (err) {
    console.error(`[download] failed: ${(err as Error).message}`);
    process.exit(1);
  }
}

main();
