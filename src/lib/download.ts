import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export type DownloadOptions = {
  /** 出力解像度の上限ピクセル。デフォルトは Remotion コンポジションに合わせて 1080。 */
  maxHeight?: number;
  /** 既存ファイルを上書きするか。デフォルト false（存在時はエラー）。 */
  overwrite?: boolean;
  /** yt-dlp の標準出力を継承するか。デフォルト true（プログレスバー表示）。 */
  verbose?: boolean;
};

export type DownloadResult = {
  /** 保存された動画の絶対パス。 */
  outputPath: string;
};

const YT_DLP_BIN = process.env.YT_DLP_BIN ?? 'yt-dlp';

export async function downloadYouTubeVideo(
  url: string,
  outputPath: string,
  options: DownloadOptions = {},
): Promise<DownloadResult> {
  const absOut = resolve(outputPath);

  if (existsSync(absOut) && !options.overwrite) {
    throw new Error(
      `既にファイルが存在します: ${absOut}\n上書きする場合は overwrite: true を指定してください。`,
    );
  }

  await mkdir(dirname(absOut), { recursive: true });

  const args = buildYtDlpArgs(url, absOut, options);

  return new Promise<DownloadResult>((resolveP, rejectP) => {
    const proc = spawn(YT_DLP_BIN, args, {
      stdio: options.verbose === false ? 'ignore' : 'inherit',
    });

    proc.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        rejectP(
          new Error(
            `yt-dlp が見つかりません。\n` +
              `  macOS: brew install yt-dlp\n` +
              `  pip:   pip3 install -U yt-dlp\n` +
              `バイナリのパスを指定するには環境変数 YT_DLP_BIN を設定してください。`,
          ),
        );
        return;
      }
      rejectP(err);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolveP({ outputPath: absOut });
      } else {
        rejectP(new Error(`yt-dlp が終了コード ${code} で失敗しました`));
      }
    });
  });
}

/**
 * yt-dlp に渡す引数を組み立てる。
 *
 * このプロジェクトのコンポジションは 1920x1080 / 30fps なので、
 * 既定では 1080p mp4 を 1 ファイルでダウンロードする想定。
 *
 * 設計上のトレードオフ:
 *   - 単一 mp4（best[ext=mp4]）  : ffmpeg 不要・速い・ただし高解像度では音声品質が落ちることがある
 *   - bestvideo+bestaudio マージ : 最高品質・ただし ffmpeg 必須・マージ時間がかかる
 *   - 解像度上限の強制           : Remotion 出力が 1080p なのでダウンロード時点で絞ると無駄が減る
 *
 * TODO(あなた): 下の return 文を、上記トレードオフを踏まえた format selector に置き換えてください。
 *               5〜10 行程度の実装になります。ヒントは関数末尾のコメントを参照。
 */
export function buildYtDlpArgs(
  url: string,
  outputPath: string,
  options: DownloadOptions,
): string[] {
  const maxHeight = options.maxHeight ?? 1080;
  const format =
    `bv*[height<=${maxHeight}][ext=mp4]+ba[ext=m4a]` +
    `/b[height<=${maxHeight}][ext=mp4]` +
    `/b[height<=${maxHeight}]`;

  return [
    '--no-playlist',
    '-f', format,
    '--merge-output-format', 'mp4',
    '-o', outputPath,
    url,
  ];
}
