import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildClipsPrompt,
  clipsResponseJsonSchema,
  parseClipsResponse,
} from './extractClips';
import type { Transcript } from './transcribe';

const sampleTranscript: Transcript = {
  language: 'ja',
  segments: [
    { startSec: 0, endSec: 5, text: 'こんにちは皆さん' },
    { startSec: 5, endSec: 12.5, text: '今日はTypeScriptの話をします' },
    { startSec: 12.5, endSec: 28, text: 'なぜリファクタが必要かというと' },
  ],
};

describe('buildClipsPrompt', () => {
  it('全 segment の text がプロンプトに含まれる', () => {
    const p = buildClipsPrompt(sampleTranscript);
    for (const seg of sampleTranscript.segments) {
      assert.ok(p.includes(seg.text), `text "${seg.text}" がプロンプトに含まれていません`);
    }
  });

  it('タイムスタンプが何らかの形でプロンプトに見える', () => {
    const p = buildClipsPrompt(sampleTranscript);
    // 12.5 が startSec / endSec として複数 segment に登場するので必ず出現
    assert.ok(/12\.5|0:12|00:12/.test(p), 'タイムスタンプ表現が見当たりません');
  });

  it('clips JSON 構造への言及がある', () => {
    const p = buildClipsPrompt(sampleTranscript);
    assert.match(p, /clips/i, 'プロンプトに "clips" の言及がありません');
  });

  it('topic を指定するとそれがプロンプトに含まれる', () => {
    const p = buildClipsPrompt(sampleTranscript, { topic: 'TypeScript の意思決定' });
    assert.match(p, /TypeScript の意思決定/);
  });

  it('topic 未指定でもエラーにならない', () => {
    const p = buildClipsPrompt(sampleTranscript);
    assert.ok(p.length > 0);
  });

  it('maxClips を指定するとプロンプト中にその数値が現れる', () => {
    const p = buildClipsPrompt(sampleTranscript, { maxClips: 3 });
    assert.match(p, /3/, 'maxClips=3 がプロンプトに反映されていません');
  });
});

describe('clipsResponseJsonSchema', () => {
  it('clips を required にした object スキーマ', () => {
    assert.equal(clipsResponseJsonSchema.type, 'object');
    assert.ok(Array.isArray(clipsResponseJsonSchema.required));
    assert.ok(clipsResponseJsonSchema.required.includes('clips'));
  });

  it('clips item は startSec / endSec を required に持つ', () => {
    const item = clipsResponseJsonSchema.properties.clips.items;
    assert.equal(item.type, 'object');
    assert.ok(item.required.includes('startSec'));
    assert.ok(item.required.includes('endSec'));
  });

  it('startSec / endSec は number で minimum: 0', () => {
    const item = clipsResponseJsonSchema.properties.clips.items;
    assert.equal(item.properties.startSec.type, 'number');
    assert.equal(item.properties.startSec.minimum, 0);
    assert.equal(item.properties.endSec.type, 'number');
  });
});

describe('parseClipsResponse', () => {
  const validClips = {
    clips: [
      { startSec: 12.5, endSec: 28, chapterTitle: '導入', caption: 'なぜ今やるのか' },
      { startSec: 145.2, endSec: 162.8 },
    ],
  };

  it('claude --output-format json のラッパから result を取り出す（result が JSON文字列）', () => {
    const wrapped = JSON.stringify({ result: JSON.stringify(validClips) });
    const r = parseClipsResponse(wrapped);
    assert.equal(r.clips.length, 2);
    assert.equal(r.clips[0].startSec, 12.5);
    assert.equal(r.clips[0].chapterTitle, '導入');
  });

  it('result がオブジェクトの場合もパースできる', () => {
    const wrapped = JSON.stringify({ result: validClips });
    const r = parseClipsResponse(wrapped);
    assert.equal(r.clips.length, 2);
  });

  it('ラッパが無く直接 clips JSON が来てもパースできる', () => {
    const r = parseClipsResponse(JSON.stringify(validClips));
    assert.equal(r.clips.length, 2);
  });

  it('clips が無い・配列でない場合は throw', () => {
    assert.throws(() => parseClipsResponse(JSON.stringify({ result: '{}' })), /clips/);
    assert.throws(
      () => parseClipsResponse(JSON.stringify({ result: { clips: 'not-array' } })),
      /clips/,
    );
  });

  it('startSec / endSec 数値以外の clip が混じっていたら throw', () => {
    const bad = { clips: [{ startSec: 'abc', endSec: 5 }] };
    assert.throws(() => parseClipsResponse(JSON.stringify(bad)), /startSec|endSec/);
  });

  it('endSec <= startSec の clip があれば throw', () => {
    const bad = { clips: [{ startSec: 10, endSec: 5 }] };
    assert.throws(() => parseClipsResponse(JSON.stringify(bad)), /endSec/);
  });

  it('result が markdown コードフェンスで囲まれていてもパースできる', () => {
    const wrapped = JSON.stringify({
      result: '```json\n{"clips":[{"startSec":1,"endSec":5}]}\n```',
    });
    const r = parseClipsResponse(wrapped);
    assert.equal(r.clips.length, 1);
  });

  it('result が前置きテキスト + JSON のミックスでも JSON 部分を抽出する', () => {
    const wrapped = JSON.stringify({
      result: 'はい、こちらです:\n\n{"clips":[{"startSec":1,"endSec":5}]}\n以上です。',
    });
    const r = parseClipsResponse(wrapped);
    assert.equal(r.clips.length, 1);
  });

  it('claude --json-schema は structured_output に格納するのでそちらを優先する', () => {
    // 実際の claude --output-format json + --json-schema の典型レスポンス
    const wrapped = JSON.stringify({
      type: 'result',
      result: '', // 空文字列のことが多い
      structured_output: {
        clips: [
          { startSec: 1517, endSec: 1547, chapterTitle: 'A' },
          { startSec: 2060, endSec: 2080, chapterTitle: 'B' },
        ],
      },
    });
    const r = parseClipsResponse(wrapped);
    assert.equal(r.clips.length, 2);
    assert.equal(r.clips[0].chapterTitle, 'A');
  });

  it('structured_output と result が両方あれば structured_output を優先', () => {
    const wrapped = JSON.stringify({
      result: '{"clips":[{"startSec":0,"endSec":1}]}',
      structured_output: {
        clips: [{ startSec: 100, endSec: 110 }],
      },
    });
    const r = parseClipsResponse(wrapped);
    assert.equal(r.clips[0].startSec, 100);
  });
});
