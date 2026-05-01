import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildWhisperArgs, parseWhisperJson } from './transcribe';

describe('buildWhisperArgs', () => {
  const AUDIO = '/tmp/audio.wav';
  const OUT = '/tmp/audio'; // whisper-cli は拡張子を付加するので base のみ
  const MODEL = '/Users/y.tsuji/.whisper-models/ggml-large-v3-turbo-q5_0.bin';

  it('-m でモデルパスを指定する', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    const idx = args.indexOf('-m');
    assert.notEqual(idx, -1);
    assert.equal(args[idx + 1], MODEL);
  });

  it('-f で音声ファイルを指定する', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    const idx = args.indexOf('-f');
    assert.notEqual(idx, -1);
    assert.equal(args[idx + 1], AUDIO);
  });

  it('-of で出力ベース名を指定する', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    const idx = args.indexOf('-of');
    assert.notEqual(idx, -1);
    assert.equal(args[idx + 1], OUT);
  });

  it('JSON 出力フラグを必ず含める', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    assert.ok(
      args.includes('-oj') || args.includes('--output-json') || args.includes('-ojf'),
      `JSON 出力フラグが含まれていません: ${args.join(' ')}`,
    );
  });

  it('language 未指定なら auto 検出を使う', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    const idx = args.indexOf('-l');
    assert.notEqual(idx, -1, '-l フラグがありません');
    assert.equal(args[idx + 1], 'auto');
  });

  it('language を指定するとそれを使う', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL, language: 'ja' });
    const idx = args.indexOf('-l');
    assert.equal(args[idx + 1], 'ja');
  });

  it('幻覚ループ抑制のため --suppress-nst を含める', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    assert.ok(
      args.includes('--suppress-nst') || args.includes('-sns'),
      `non-speech token 抑制フラグが含まれていません: ${args.join(' ')}`,
    );
  });

  it('temperature fallback 無効化のため -nf を含める', () => {
    const args = buildWhisperArgs(AUDIO, OUT, { modelPath: MODEL });
    assert.ok(
      args.includes('-nf') || args.includes('--no-fallback'),
      `--no-fallback フラグが含まれていません: ${args.join(' ')}`,
    );
  });
});

describe('parseWhisperJson', () => {
  // whisper.cpp の典型的な出力形式
  const sampleOutput = {
    systeminfo: '...',
    model: { type: 'large-v3-turbo' },
    params: {},
    result: { language: 'ja' },
    transcription: [
      {
        timestamps: { from: '00:00:00,000', to: '00:00:04,500' },
        offsets: { from: 0, to: 4500 },
        text: 'こんにちは',
      },
      {
        timestamps: { from: '00:00:04,500', to: '00:00:09,200' },
        offsets: { from: 4500, to: 9200 },
        text: '今日は暑いですね',
      },
    ],
  };

  it('language を取得する', () => {
    const t = parseWhisperJson(sampleOutput);
    assert.equal(t.language, 'ja');
  });

  it('segments の数が一致する', () => {
    const t = parseWhisperJson(sampleOutput);
    assert.equal(t.segments.length, 2);
  });

  it('offsets(ms)を秒に変換する', () => {
    const t = parseWhisperJson(sampleOutput);
    assert.equal(t.segments[0].startSec, 0);
    assert.equal(t.segments[0].endSec, 4.5);
    assert.equal(t.segments[1].startSec, 4.5);
    assert.equal(t.segments[1].endSec, 9.2);
  });

  it('text の前後空白を trim する', () => {
    const withSpace = {
      ...sampleOutput,
      transcription: [
        { offsets: { from: 0, to: 1000 }, timestamps: { from: '', to: '' }, text: '  hello  ' },
      ],
    };
    const t = parseWhisperJson(withSpace);
    assert.equal(t.segments[0].text, 'hello');
  });

  it('不正な入力は throw する', () => {
    assert.throws(() => parseWhisperJson(null), /whisper/i);
    assert.throws(() => parseWhisperJson({}), /transcription/);
  });
});
