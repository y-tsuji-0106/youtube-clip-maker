import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildYtDlpArgs } from './download';

describe('buildYtDlpArgs', () => {
  const URL = 'https://youtu.be/dQw4w9WgXcQ';
  const OUT = '/tmp/source.mp4';

  it('プレイリストとして展開しない (--no-playlist)', () => {
    const args = buildYtDlpArgs(URL, OUT, {});
    assert.ok(args.includes('--no-playlist'), `--no-playlist が含まれていません: ${args.join(' ')}`);
  });

  it('出力先を -o で固定する', () => {
    const args = buildYtDlpArgs(URL, OUT, {});
    const idx = args.indexOf('-o');
    assert.notEqual(idx, -1, '-o フラグが見つかりません');
    assert.equal(args[idx + 1], OUT, `-o の値が outputPath と一致しません: ${args[idx + 1]}`);
  });

  it('URL が引数のどこかに含まれる', () => {
    const args = buildYtDlpArgs(URL, OUT, {});
    assert.ok(args.includes(URL), `URL が引数に含まれていません: ${args.join(' ')}`);
  });

  it('maxHeight 未指定なら 1080 を上限にする', () => {
    const args = buildYtDlpArgs(URL, OUT, {});
    const formatIdx = args.indexOf('-f');
    assert.notEqual(formatIdx, -1, '-f フラグが見つかりません');
    const formatStr = args[formatIdx + 1];
    assert.match(formatStr, /height\s*<=?\s*1080/, `format に 1080p 上限が含まれていません: ${formatStr}`);
  });

  it('maxHeight 指定時はその値を上限に使う', () => {
    const args = buildYtDlpArgs(URL, OUT, { maxHeight: 720 });
    const formatStr = args[args.indexOf('-f') + 1];
    assert.match(formatStr, /height\s*<=?\s*720/, `format に 720p 上限が含まれていません: ${formatStr}`);
    assert.doesNotMatch(formatStr, /height\s*<=?\s*1080/, '720 指定時に 1080 が残っています');
  });

  it('最終出力が mp4 になるよう指示する', () => {
    const args = buildYtDlpArgs(URL, OUT, {});
    const formatStr = args[args.indexOf('-f') + 1];
    const hasMp4InFormat = /ext\s*=\s*mp4/.test(formatStr);
    const hasMergeMp4 =
      args.includes('--merge-output-format') &&
      args[args.indexOf('--merge-output-format') + 1] === 'mp4';
    const hasRemuxMp4 =
      args.includes('--remux-video') && args[args.indexOf('--remux-video') + 1] === 'mp4';
    assert.ok(
      hasMp4InFormat || hasMergeMp4 || hasRemuxMp4,
      `mp4 を強制する指定がありません: ${args.join(' ')}`,
    );
  });
});
