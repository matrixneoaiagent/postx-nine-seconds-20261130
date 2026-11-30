import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_POST_JSON_BYTES = 16384;
const X_POST_URL_RE =
  /^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]+\/status|i\/web\/status)\/([0-9]+)(?:[?#].*)?$/;

function validatePostFile(path: string): { url: string; bytes: number } {
  const bytes = statSync(path).size;
  if (bytes === 0 || bytes > MAX_POST_JSON_BYTES) {
    throw new Error(`POST.json size ${bytes} bytes is outside 1..${MAX_POST_JSON_BYTES}`);
  }
  const raw = readFileSync(path, 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('POST.json must be a JSON object');
  }
  const url = (parsed as Record<string, unknown>).url;
  if (typeof url !== 'string' || !X_POST_URL_RE.test(url)) {
    throw new Error(`POST.json.url must be a valid X status URL, got ${String(url)}`);
  }
  return { url, bytes };
}

function main(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const sourcePath = join(botDir, 'POST.json');
  const targetPath = join(outputDir, 'POST.json');

  const { url, bytes } = validatePostFile(sourcePath);
  mkdirSync(outputDir, { recursive: true });
  copyFileSync(sourcePath, targetPath);

  console.log(`wrote ${targetPath} (${bytes} bytes, url=${url})`);
}

try {
  main();
} catch (err) {
  console.error(`main.ts failed: ${(err as Error).message}`);
  process.exit(1);
}
