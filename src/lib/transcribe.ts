import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { readJsonCache, writeJsonCache } from './cache';

export type TranscriptSegment = {
  startSec: number;
  endSec: number;
  text: string;
};

export type Transcript = {
  language: string;
  segments: TranscriptSegment[];
};

export type WhisperOptions = {
  /** ggml モデルファイルへの絶対パス。 */
  modelPath: string;
  /** 言語コード（'ja', 'en' 等）。未指定で 'auto'。 */
  language?: string;
  /** verbose プログレス表示するか。デフォルト true。 */
  verbose?: boolean;
};

const DEFAULT_MODEL =
  process.env.WHISPER_MODEL ?? resolve(homedir(), '.whisper-models/ggml-large-v3-turbo-q5_0.bin');

const FFMPEG_BIN = process.env.FFMPEG_BIN ?? 'ffmpeg';
const WHISPER_BIN = process.env.WHISPER_BIN ?? 'whisper-cli';

export function buildWhisperArgs(
  audioPath: string,
  outBase: string,
  options: WhisperOptions,
): string[] {
  return [
    '-m', options.modelPath,
    '-f', audioPath,
    '-of', outBase,
    '-oj',
    '-l', options.language ?? 'auto',
    '-np',
    '--suppress-nst',
    '-nf',
  ];
}

export function parseWhisperJson(raw: unknown): Transcript {
  if (!raw || typeof raw !== 'object') {
    throw new Error('whisper-cli の出力が不正です（オブジェクトではない）');
  }
  const obj = raw as Record<string, unknown>;
  const transcription = obj.transcription;
  if (!Array.isArray(transcription)) {
    throw new Error('whisper-cli の出力に transcription 配列がありません');
  }

  const result = obj.result as Record<string, unknown> | undefined;
  const language = typeof result?.language === 'string' ? result.language : 'unknown';

  const segments: TranscriptSegment[] = transcription.map((seg: Record<string, unknown>) => {
    const offsets = seg.offsets as Record<string, number> | undefined;
    if (!offsets || typeof offsets.from !== 'number' || typeof offsets.to !== 'number') {
      throw new Error('whisper-cli の segment に offsets が無い');
    }
    return {
      startSec: offsets.from / 1000,
      endSec: offsets.to / 1000,
      text: String(seg.text ?? '').trim(),
    };
  });

  return { language, segments };
}

async function runProc(
  cmd: string,
  args: string[],
  options: { verbose?: boolean } = {},
): Promise<void> {
  return new Promise((resolveP, rejectP) => {
    const proc = spawn(cmd, args, {
      stdio: options.verbose === false ? 'ignore' : 'inherit',
    });
    proc.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        rejectP(new Error(`${cmd} が見つかりません。PATH に通っているか確認してください。`));
        return;
      }
      rejectP(err);
    });
    proc.on('close', (code) => {
      if (code === 0) resolveP();
      else rejectP(new Error(`${cmd} が終了コード ${code} で失敗しました`));
    });
  });
}

async function extractAudio(
  videoPath: string,
  outWavPath: string,
  options: { verbose?: boolean } = {},
): Promise<void> {
  await mkdir(dirname(outWavPath), { recursive: true });
  await runProc(
    FFMPEG_BIN,
    [
      '-y',
      '-i', videoPath,
      '-vn',
      '-ac', '1',
      '-ar', '16000',
      '-f', 'wav',
      outWavPath,
    ],
    options,
  );
}

export type TranscribeVideoOptions = WhisperOptions & {
  /** キャッシュキー。指定すると .cache/<key>/transcript.json を読み書きする。 */
  cacheKey?: string;
  /** キャッシュを無視して再生成する。 */
  force?: boolean;
};

export async function transcribeVideo(
  videoPath: string,
  options: Partial<TranscribeVideoOptions> = {},
): Promise<Transcript> {
  const opts: TranscribeVideoOptions = {
    modelPath: options.modelPath ?? DEFAULT_MODEL,
    language: options.language,
    verbose: options.verbose,
    cacheKey: options.cacheKey,
    force: options.force,
  };

  if (!existsSync(opts.modelPath)) {
    throw new Error(
      `Whisper モデルが見つかりません: ${opts.modelPath}\n` +
        `環境変数 WHISPER_MODEL でパスを指定するか、モデルをダウンロードしてください。`,
    );
  }

  if (opts.cacheKey && !opts.force) {
    const cached = await readJsonCache<Transcript>(opts.cacheKey, 'transcript.json');
    if (cached) {
      if (opts.verbose !== false) {
        console.log(`[transcribe] cache hit: ${opts.cacheKey}/transcript.json`);
      }
      return cached;
    }
  }

  const tmpBase = resolve(`/tmp/yt-clip-${process.pid}-${Date.now()}`);
  const wavPath = `${tmpBase}.wav`;
  const jsonBase = `${tmpBase}.transcript`;
  const jsonPath = `${jsonBase}.json`;

  try {
    if (opts.verbose !== false) console.log(`[transcribe] extracting audio -> ${wavPath}`);
    await extractAudio(videoPath, wavPath, { verbose: opts.verbose });

    if (opts.verbose !== false) console.log(`[transcribe] running whisper-cli`);
    await runProc(
      WHISPER_BIN,
      buildWhisperArgs(wavPath, jsonBase, opts),
      { verbose: opts.verbose },
    );

    const raw = JSON.parse(await readFile(jsonPath, 'utf8'));
    const transcript = parseWhisperJson(raw);

    if (opts.cacheKey) {
      await writeJsonCache(opts.cacheKey, 'transcript.json', transcript);
    }
    return transcript;
  } finally {
    await Promise.allSettled([
      rm(wavPath, { force: true }),
      rm(jsonPath, { force: true }),
    ]);
  }
}
