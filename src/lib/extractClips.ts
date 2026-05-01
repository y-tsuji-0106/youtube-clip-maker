import { spawn } from 'node:child_process';
import { readJsonCache, writeJsonCache } from './cache';
import type { Transcript } from './transcribe';

export type Clip = {
  startSec: number;
  endSec: number;
  chapterTitle?: string;
  caption?: string;
};

export type ClipsResponse = {
  clips: Clip[];
};

export type BuildPromptOptions = {
  /** ハイライト抽出のテーマ。任意の自由記述。 */
  topic?: string;
  /** クリップ数の上限。デフォルト 5。 */
  maxClips?: number;
};

export const clipsResponseJsonSchema = {
  type: 'object',
  properties: {
    clips: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          startSec: { type: 'number', minimum: 0 },
          endSec: { type: 'number', minimum: 0 },
          chapterTitle: { type: 'string' },
          caption: { type: 'string' },
        },
        required: ['startSec', 'endSec'],
      },
    },
  },
  required: ['clips'],
} as const;

export function buildClipsPrompt(
  transcript: Transcript,
  options: BuildPromptOptions = {},
): string {
  const { topic, maxClips = 5 } = options;

  const transcriptText = transcript.segments
    .map((s) => `[${s.startSec.toFixed(1)}s-${s.endSec.toFixed(1)}s] ${s.text}`)
    .join('\n');

  // ────────────────────────────────────────────────────────────
  // TODO(あなた): 動画のジャンルや好みに合わせて以下の指示文を編集してください。
  // 試行錯誤しても契約テスト（buildClipsPrompt）が通れば OK。
  // ────────────────────────────────────────────────────────────
  const directive = `あなたは動画のハイライト抽出を行う編集者です。
以下の文字起こしから、${maxClips} 件以下のハイライトクリップを選んでください。

判断基準:
- トピックの転換点 / 結論の発話 / 印象的なやり取り / 重要な意思決定 を優先する
- 1 クリップは 10〜30 秒程度が目安（短すぎず冗長でもなく）
- 文字起こしに実在するタイムスタンプの範囲のみを使う

各クリップに付ける情報:
- startSec / endSec: 上の文字起こしから決定
- chapterTitle (任意): その区間のテーマを 10 文字以内で
- caption (任意): キャッチコピーを 30 文字以内で

返答は { "clips": [...] } 形式の JSON のみ。前置き・後書き禁止。`;

  const topicLine = topic ? `\nテーマ: ${topic}` : '';

  return `${directive}
${topicLine}

言語: ${transcript.language}

文字起こし:
${transcriptText}
`;
}

function tryParseJson(s: string): unknown | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function extractJsonFromText(text: string): string {
  let s = text.trim();
  s = s.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    return s.slice(start, end + 1);
  }
  return s;
}

export function parseClipsResponse(rawJsonText: string): ClipsResponse {
  const parsed = tryParseJson(rawJsonText);
  if (parsed === null) {
    throw new Error(
      `extractClips: 応答が JSON ではありません: ${rawJsonText.slice(0, 200)}`,
    );
  }

  let candidate: unknown = parsed;

  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;

    // Priority 1: claude --json-schema は structured_output に格納する
    if (obj.structured_output && typeof obj.structured_output === 'object') {
      const so = obj.structured_output as Record<string, unknown>;
      if (Array.isArray(so.clips)) {
        candidate = so;
      }
    }

    // Priority 2: claude --output-format json (schema 無し) の典型: result 文字列に JSON
    if (candidate === parsed && 'result' in obj && !('clips' in obj)) {
      const result = obj.result;
      if (typeof result === 'string') {
        const direct = tryParseJson(result);
        if (direct !== null) {
          candidate = direct;
        } else {
          const fenced = tryParseJson(extractJsonFromText(result));
          if (fenced === null) {
            throw new Error(
              `extractClips: result フィールドが JSON 文字列としてパースできません. 先頭500文字: ${result.slice(0, 500)}`,
            );
          }
          candidate = fenced;
        }
      } else if (result && typeof result === 'object') {
        candidate = result;
      }
    }
  }

  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !Array.isArray((candidate as { clips: unknown }).clips)
  ) {
    throw new Error('extractClips: clips 配列が見つかりません');
  }

  const clips = (candidate as { clips: unknown[] }).clips;
  for (const c of clips) {
    if (!c || typeof c !== 'object') {
      throw new Error(`extractClips: clip がオブジェクトではない: ${JSON.stringify(c)}`);
    }
    const obj = c as Record<string, unknown>;
    if (typeof obj.startSec !== 'number') {
      throw new Error(`extractClips: startSec が数値ではない: ${JSON.stringify(c)}`);
    }
    if (typeof obj.endSec !== 'number') {
      throw new Error(`extractClips: endSec が数値ではない: ${JSON.stringify(c)}`);
    }
    if (obj.endSec <= obj.startSec) {
      throw new Error(`extractClips: endSec が startSec 以下: ${JSON.stringify(c)}`);
    }
  }

  return { clips: clips as Clip[] };
}

const CLAUDE_BIN = process.env.CLAUDE_BIN ?? 'claude';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL ?? 'claude-sonnet-4-6';

async function callClaudeWithSchema(
  userMessage: string,
  options: { verbose?: boolean } = {},
): Promise<string> {
  return new Promise((resolveP, rejectP) => {
    const args = [
      '-p',
      '--model', CLAUDE_MODEL,
      '--output-format', 'json',
      '--json-schema', JSON.stringify(clipsResponseJsonSchema),
    ];
    const proc = spawn(CLAUDE_BIN, args, {
      stdio: ['pipe', 'pipe', options.verbose === false ? 'ignore' : 'inherit'],
    });
    let out = '';
    proc.stdout.on('data', (d: Buffer) => {
      out += d.toString();
    });
    proc.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        rejectP(new Error('claude CLI が見つかりません。Claude Code をインストールしてください。'));
        return;
      }
      rejectP(err);
    });
    proc.on('close', (code) => {
      if (code === 0) resolveP(out);
      else rejectP(new Error(`claude が終了コード ${code} で失敗しました`));
    });
    proc.stdin.write(userMessage);
    proc.stdin.end();
  });
}

export type ExtractClipsOptions = BuildPromptOptions & {
  cacheKey?: string;
  force?: boolean;
  verbose?: boolean;
};

export async function extractClips(
  transcript: Transcript,
  options: ExtractClipsOptions = {},
): Promise<ClipsResponse> {
  if (options.cacheKey && !options.force) {
    const cached = await readJsonCache<ClipsResponse>(options.cacheKey, 'clips.json');
    if (cached) {
      if (options.verbose !== false) {
        console.log(`[extractClips] cache hit: ${options.cacheKey}/clips.json`);
      }
      return cached;
    }
  }

  const prompt = buildClipsPrompt(transcript, options);

  if (options.verbose !== false) {
    console.log(`[extractClips] calling claude (transcript: ${transcript.segments.length} segs)`);
  }

  const raw = await callClaudeWithSchema(prompt, { verbose: options.verbose });

  let parsed: ClipsResponse;
  try {
    parsed = parseClipsResponse(raw);
  } catch (err) {
    const debugPath = `/tmp/auto-clip-debug-${Date.now()}.json`;
    const { writeFile } = await import('node:fs/promises');
    await writeFile(debugPath, raw, 'utf8');
    console.error(`[extractClips] parse 失敗。生レスポンスを ${debugPath} に保存しました`);
    throw err;
  }

  if (options.cacheKey) {
    await writeJsonCache(options.cacheKey, 'clips.json', parsed);
  }
  return parsed;
}
