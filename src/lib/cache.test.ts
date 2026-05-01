import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { videoIdFromUrl } from './cache';

describe('videoIdFromUrl', () => {
  it('youtu.be 短縮 URL からID抽出', () => {
    assert.equal(videoIdFromUrl('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  });

  it('youtu.be URL に t= パラメータがあっても無視', () => {
    assert.equal(videoIdFromUrl('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  });

  it('watch?v= 形式からID抽出', () => {
    assert.equal(videoIdFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  });

  it('watch?v= に list やその他パラメータが付いていてもID抽出', () => {
    assert.equal(
      videoIdFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLxxx&t=15s'),
      'dQw4w9WgXcQ',
    );
  });

  it('youtube.com/shorts/ からID抽出', () => {
    assert.equal(videoIdFromUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  });

  it('m.youtube.com (mobile) からも抽出できる', () => {
    assert.equal(videoIdFromUrl('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  });

  it('YouTube URL でない場合は throw', () => {
    assert.throws(() => videoIdFromUrl('https://example.com/foo'), /YouTube URL/);
  });
});
