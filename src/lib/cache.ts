import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const CACHE_DIR = resolve(__dirname, '../../.cache');

export function videoIdFromUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error(`YouTube URL ではありません: ${url}`);
  }

  if (u.hostname === 'youtu.be') {
    const id = u.pathname.replace(/^\//, '').split('/')[0];
    if (id) return id;
  }

  if (/(?:^|\.)youtube\.com$/.test(u.hostname)) {
    const v = u.searchParams.get('v');
    if (v) return v;
    const m = u.pathname.match(/^\/shorts\/([^/?]+)/);
    if (m) return m[1];
  }

  throw new Error(`YouTube URL からビデオ ID を抽出できません: ${url}`);
}

export function cachePathFor(videoId: string, name: string): string {
  return resolve(CACHE_DIR, videoId, name);
}

export async function readJsonCache<T>(videoId: string, name: string): Promise<T | null> {
  const p = cachePathFor(videoId, name);
  if (!existsSync(p)) return null;
  const raw = await readFile(p, 'utf8');
  return JSON.parse(raw) as T;
}

export async function writeJsonCache(
  videoId: string,
  name: string,
  value: unknown,
): Promise<void> {
  const p = cachePathFor(videoId, name);
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, JSON.stringify(value, null, 2), 'utf8');
}
