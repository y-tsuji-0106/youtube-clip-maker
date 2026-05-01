import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { videoIdFromUrl } from '../lib/cache';
import { downloadYouTubeVideo } from '../lib/download';
import { extractClips } from '../lib/extractClips';
import { transcribeVideo } from '../lib/transcribe';

const PROJECT_ROOT = resolve(__dirname, '../..');
const PUBLIC_DIR = resolve(PROJECT_ROOT, 'public');
const EXAMPLES_DIR = resolve(PROJECT_ROOT, 'examples');

type Args = {
  url: string;
  topic?: string;
  maxClips: number;
  force: boolean;
  language?: string;
};

function parseArgs(argv: string[]): Args {
  const args: Args = { url: '', maxClips: 5, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--topic') args.topic = argv[++i];
    else if (a === '--max-clips') args.maxClips = Number.parseInt(argv[++i] ?? '', 10);
    else if (a === '--language') args.language = argv[++i];
    else if (a === '--force') args.force = true;
    else if (!a.startsWith('--') && !args.url) args.url = a;
  }
  return args;
}

function usage(): never {
  console.error(
    'Usage: tsx src/scripts/auto-clip.ts <youtube-url> [--topic "..."] [--max-clips N] [--language ja] [--force]',
  );
  console.error('Example: tsx src/scripts/auto-clip.ts https://youtu.be/xxx --topic "技術の意思決定" --max-clips 5');
  process.exit(1);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args.url) usage();
  if (!Number.isFinite(args.maxClips) || args.maxClips < 1) {
    console.error('--max-clips は 1 以上の整数を指定してください');
    process.exit(1);
  }

  const videoId = videoIdFromUrl(args.url);
  const videoPath = resolve(PUBLIC_DIR, `${videoId}.mp4`);
  const scriptPath = resolve(EXAMPLES_DIR, `${videoId}-clip-script.json`);

  console.log(`[auto-clip] videoId=${videoId}`);

  // 1) Download
  if (existsSync(videoPath) && !args.force) {
    console.log(`[auto-clip] (1/3) download SKIPPED (exists): ${videoPath}`);
  } else {
    console.log(`[auto-clip] (1/3) download -> ${videoPath}`);
    await downloadYouTubeVideo(args.url, videoPath, { overwrite: args.force });
  }

  // 2) Transcribe
  console.log(`[auto-clip] (2/3) transcribe`);
  const transcript = await transcribeVideo(videoPath, {
    cacheKey: videoId,
    force: args.force,
    language: args.language,
  });
  console.log(
    `[auto-clip]     ${transcript.segments.length} segments (lang=${transcript.language})`,
  );

  // 3) Extract clips
  console.log(`[auto-clip] (3/3) extract clips`);
  const { clips } = await extractClips(transcript, {
    topic: args.topic,
    maxClips: args.maxClips,
    cacheKey: videoId,
    force: args.force,
  });
  console.log(`[auto-clip]     ${clips.length} clips`);

  // 4) Write Remotion clip script
  const clipScript = {
    sourceVideo: `${videoId}.mp4`,
    fps: 30,
    width: 1920,
    height: 1080,
    clips,
  };
  await mkdir(EXAMPLES_DIR, { recursive: true });
  await writeFile(scriptPath, `${JSON.stringify(clipScript, null, 2)}\n`, 'utf8');

  console.log(`[auto-clip] done.`);
  console.log(`[auto-clip] script: ${scriptPath}`);
  console.log(`[auto-clip] render: npx remotion render src/index.ts Clip out/${videoId}.mp4 --props=${scriptPath}`);
}

main().catch((err: Error) => {
  console.error(`[auto-clip] failed: ${err.message}`);
  process.exit(1);
});
