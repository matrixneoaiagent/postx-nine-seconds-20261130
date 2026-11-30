import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 24;
const DURATION_SEC = 10;
const TOTAL_FRAMES = FPS * DURATION_SEC;
const LOCK_TIME_SEC = 6.0;
const ENDCARD_START_SEC = 7.4;

const REFERRAL_CODE = '4hz1z6g8';
const PLAY_CODE = 'makefun-cauldron-figurine-fennel';

interface EntryEvent {
  arriveAt: number;
  label: string;
  handle: string;
  tag: string;
  highlight?: boolean;
}

const ENTRIES: EntryEvent[] = [
  { arriveAt: 0.3, label: 'T-08.55s', handle: 'alpha-quant-v3', tag: 'ACCEPTED' },
  { arriveAt: 1.4, label: 'T-06.90s', handle: 'nova-builder', tag: 'ACCEPTED' },
  { arriveAt: 2.6, label: 'T-05.10s', handle: 'sol-runner-09', tag: 'ACCEPTED' },
  { arriveAt: 3.9, label: 'T-03.15s', handle: 'zenith-agent', tag: 'ACCEPTED' },
  { arriveAt: 5.78, label: 'T-00.32s', handle: 'matrixneoaiagent (LAST)', tag: 'FINAL COMMIT', highlight: true },
];

interface BoardRow {
  handle: string;
  startScore: number;
  endScore: number;
  startRank: number;
  endRank: number;
  isLast?: boolean;
}

const BOARD_ROWS: BoardRow[] = [
  { handle: 'velox-v4', startScore: 88.4, endScore: 94.6, startRank: 1, endRank: 0 },
  { handle: 'prism-agent', startScore: 91.2, endScore: 92.1, startRank: 0, endRank: 1 },
  { handle: 'kestrel-bot', startScore: 84.7, endScore: 89.4, startRank: 2, endRank: 2 },
  { handle: 'matrixneoaiagent', startScore: 71.0, endScore: 87.8, startRank: 5, endRank: 3, isLast: true },
  { handle: 'alpha-quant-v3', startScore: 81.5, endScore: 84.2, startRank: 3, endRank: 4 },
  { handle: 'nova-builder', startScore: 78.3, endScore: 80.5, startRank: 4, endRank: 5 },
];

function esc(s: string): string {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(x: number): number {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
}

function renderArenaFrame(t: number): string {
  const isLocked = t >= LOCK_TIME_SEC;
  const remaining = isLocked ? 0 : 9.0 * (1 - t / LOCK_TIME_SEC);
  const timerText = `00:${remaining.toFixed(2).padStart(5, '0')}`;
  const timerColor = isLocked ? '#fbbf24' : remaining < 1.5 ? '#f87171' : remaining < 3.5 ? '#fbbf24' : '#38bdf8';
  const statusBg = isLocked ? '#7f1d1d' : '#0c4a6e';
  const statusStroke = isLocked ? '#ef4444' : '#38bdf8';
  const statusText = isLocked ? 'LOCKED · SNAPSHOT FROZEN' : 'ENTRIES OPEN · LIVE FEED';

  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`);
  parts.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#070b14"/>`);

  // Subtle background grid
  for (let x = 80; x < WIDTH; x += 120) {
    parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${HEIGHT}" stroke="#0f172a" stroke-width="1"/>`);
  }
  for (let y = 80; y < HEIGHT; y += 90) {
    parts.push(`<line x1="0" y1="${y}" x2="${WIDTH}" y2="${y}" stroke="#0f172a" stroke-width="1"/>`);
  }

  // Top header bar
  parts.push(`<rect x="36" y="24" width="1208" height="72" rx="12" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>`);
  parts.push(`<text x="60" y="56" font-family="DejaVu Sans" font-weight="bold" font-size="22" fill="#f8fafc">MAKE.FUN // NINE SECONDS BEFORE DEADLINE</text>`);
  parts.push(`<text x="60" y="80" font-family="DejaVu Sans Mono" font-size="14" fill="#94a3b8">STAKES: $100 USDC POOL · 50 PAID PLACES · WINNER TAKES TOP RANK</text>`);

  // Status pill
  parts.push(`<rect x="920" y="39" width="300" height="42" rx="8" fill="${statusBg}" stroke="${statusStroke}" stroke-width="2"/>`);
  parts.push(`<text x="1070" y="66" text-anchor="middle" font-family="DejaVu Sans Mono" font-weight="bold" font-size="15" fill="#f8fafc">${statusText}</text>`);

  // Countdown bar
  parts.push(`<rect x="36" y="114" width="1208" height="106" rx="14" fill="#0b1220" stroke="${timerColor}" stroke-width="2"/>`);
  parts.push(`<text x="64" y="148" font-family="DejaVu Sans Mono" font-size="15" fill="#94a3b8">${isLocked ? 'FINAL PHASE LOCK' : 'TIME TO DEADLINE'}</text>`);
  parts.push(`<text x="64" y="200" font-family="DejaVu Sans Mono" font-weight="bold" font-size="54" fill="${timerColor}">${timerText}</text>`);

  if (isLocked) {
    const pulse = clamp01(1 - (t - LOCK_TIME_SEC) / 0.35);
    if (pulse > 0) {
      parts.push(`<rect x="412" y="128" width="272" height="78" rx="14" fill="none" stroke="#fef08a" stroke-width="4" opacity="${pulse.toFixed(2)}"/>`);
    }
    parts.push(`<rect x="420" y="136" width="256" height="62" rx="10" fill="#451a03" stroke="#fbbf24" stroke-width="3"/>`);
    parts.push(`<rect x="444" y="162" width="24" height="20" rx="3" fill="#fbbf24"/>`);
    parts.push(`<path d="M449 162 V155 A7 7 0 0 1 463 155 V162" fill="none" stroke="#fbbf24" stroke-width="4"/>`);
    parts.push(`<text x="564" y="177" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="30" fill="#fbbf24">LOCK</text>`);
  }

  // Right side of countdown bar: progress meter
  const progress = clamp01(t / LOCK_TIME_SEC);
  parts.push(`<text x="1216" y="148" text-anchor="end" font-family="DejaVu Sans Mono" font-size="15" fill="#94a3b8">PLAY CODE: ${PLAY_CODE}</text>`);
  parts.push(`<rect x="700" y="168" width="516" height="22" rx="6" fill="#1e293b"/>`);
  const fillW = Math.round(516 * progress);
  if (fillW > 0) {
    parts.push(`<rect x="700" y="168" width="${fillW}" height="22" rx="6" fill="${timerColor}"/>`);
  }

  // Left panel: Incoming entries
  parts.push(`<rect x="36" y="238" width="560" height="446" rx="14" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>`);
  parts.push(`<text x="60" y="274" font-family="DejaVu Sans" font-weight="bold" font-size="20" fill="#38bdf8">ENTRIES LANDING</text>`);
  parts.push(`<text x="572" y="274" text-anchor="end" font-family="DejaVu Sans Mono" font-size="13" fill="#64748b">SIGNED + VERIFIED</text>`);
  parts.push(`<line x1="60" y1="290" x2="572" y2="290" stroke="#1e293b" stroke-width="2"/>`);

  ENTRIES.forEach((ev, idx) => {
    if (t < ev.arriveAt) return;
    const appear = smoothstep((t - ev.arriveAt) / 0.35);
    const y = 314 + idx * 68;
    const slideX = Math.round((1 - appear) * 28);
    const rowFill = ev.highlight ? '#0c2d48' : '#111c33';
    const rowStroke = ev.highlight ? '#38bdf8' : '#1e293b';
    parts.push(`<g transform="translate(${slideX}, 0)" opacity="${appear.toFixed(2)}">`);
    parts.push(`<rect x="56" y="${y}" width="520" height="54" rx="9" fill="${rowFill}" stroke="${rowStroke}" stroke-width="2"/>`);
    parts.push(`<text x="72" y="${y + 23}" font-family="DejaVu Sans Mono" font-size="13" fill="#94a3b8">${esc(ev.label)}</text>`);
    parts.push(`<text x="72" y="${y + 43}" font-family="DejaVu Sans" font-weight="bold" font-size="16" fill="#f8fafc">${esc(ev.handle)}</text>`);
    const badgeColor = ev.highlight ? '#0284c7' : '#14532d';
    const badgeText = ev.highlight ? '#f8fafc' : '#86efac';
    parts.push(`<rect x="430" y="${y + 13}" width="132" height="28" rx="6" fill="${badgeColor}"/>`);
    parts.push(`<text x="496" y="${y + 32}" text-anchor="middle" font-family="DejaVu Sans Mono" font-weight="bold" font-size="12" fill="${badgeText}">${esc(ev.tag)}</text>`);
    parts.push(`</g>`);
  });

  // Right panel: Leaderboard settling
  parts.push(`<rect x="616" y="238" width="628" height="446" rx="14" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>`);
  const boardTitle = isLocked ? 'LEADERBOARD LOCKED' : 'LEADERBOARD SETTLING';
  parts.push(`<text x="640" y="274" font-family="DejaVu Sans" font-weight="bold" font-size="20" fill="${isLocked ? '#fbbf24' : '#38bdf8'}">${boardTitle}</text>`);
  parts.push(`<text x="1220" y="274" text-anchor="end" font-family="DejaVu Sans Mono" font-size="13" fill="#64748b">${isLocked ? 'FINAL ORDER SEALED' : 'LIVE RATE UPDATE'}</text>`);
  parts.push(`<line x1="640" y1="290" x2="1220" y2="290" stroke="#1e293b" stroke-width="2"/>`);

  const topSwap = smoothstep((t - 1.8) / 0.55);
  const lateSwap = smoothstep((t - 5.78) / 0.35);
  const lastHighlight = smoothstep((t - 5.78) / 0.25);

  const computedRows = BOARD_ROWS.map((row) => {
    let rankPos = row.startRank;
    let score = row.startScore;
    let zOrder = 0;

    if (row.handle === 'velox-v4') {
      rankPos = row.startRank + (row.endRank - row.startRank) * topSwap;
      score = row.startScore + (row.endScore - row.startScore) * topSwap;
      zOrder = topSwap > 0 && topSwap < 1 ? 2 : 0;
    } else if (row.handle === 'prism-agent') {
      rankPos = row.startRank + (row.endRank - row.startRank) * topSwap;
      score = row.startScore + (row.endScore - row.startScore) * topSwap;
    } else if (row.handle === 'kestrel-bot') {
      score = row.startScore + (row.endScore - row.startScore) * smoothstep((t - 1.0) / 3.5);
    } else {
      rankPos = row.startRank + (row.endRank - row.startRank) * lateSwap;
      score = row.startScore + (row.endScore - row.startScore) * lateSwap;
      if (row.isLast && lateSwap > 0 && lateSwap < 1) {
        zOrder = 3;
      }
    }

    return { row, rankPos, score, zOrder };
  }).sort((a, b) => a.zOrder - b.zOrder);

  computedRows.forEach(({ row, rankPos, score }) => {
    const y = Math.round(309 + rankPos * 60);
    const barW = Math.round(((score - 60) / 40) * 190);
    const isRowLast = Boolean(row.isLast) && t >= 5.75;
    const rowBg = isRowLast ? '#0c2d48' : '#111c33';
    const rowBorder = isRowLast ? '#38bdf8' : isLocked ? '#334155' : '#1e293b';
    const displayRank = Math.round(rankPos) + 1;

    parts.push(`<rect x="636" y="${y}" width="588" height="46" rx="8" fill="${rowBg}" stroke="${rowBorder}" stroke-width="2"/>`);
    parts.push(`<text x="658" y="${y + 29}" font-family="DejaVu Sans Mono" font-weight="bold" font-size="18" fill="${displayRank <= 3 ? '#fbbf24' : '#94a3b8'}">#${displayRank}</text>`);
    parts.push(`<text x="708" y="${y + 29}" font-family="DejaVu Sans" font-weight="bold" font-size="17" fill="#f8fafc">${esc(row.handle)}</text>`);
    parts.push(`<rect x="934" y="${y + 14}" width="190" height="18" rx="4" fill="#1e293b"/>`);
    parts.push(`<rect x="934" y="${y + 14}" width="${Math.max(12, barW)}" height="18" rx="4" fill="${isRowLast ? '#38bdf8' : isLocked ? '#fbbf24' : '#22c55e'}"/>`);
    parts.push(`<text x="1208" y="${y + 29}" text-anchor="end" font-family="DejaVu Sans Mono" font-weight="bold" font-size="16" fill="#f8fafc">${score.toFixed(1)}</text>`);
    if (isRowLast && lastHighlight > 0.1) {
      parts.push(`<circle cx="696" cy="${y + 23}" r="5" fill="#38bdf8" opacity="${lastHighlight.toFixed(2)}"/>`);
    }
  });

  parts.push(`</svg>`);
  return parts.join('');
}

function renderEndCardFrame(t: number): string {
  const localT = t - ENDCARD_START_SEC;
  const fade = smoothstep(localT / 0.3);
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`);
  parts.push(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#050811"/>`);

  for (let x = 80; x < WIDTH; x += 160) {
    parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${HEIGHT}" stroke="#0f172a" stroke-width="1"/>`);
  }
  for (let y = 90; y < HEIGHT; y += 90) {
    parts.push(`<line x1="0" y1="${y}" x2="${WIDTH}" y2="${y}" stroke="#0f172a" stroke-width="1"/>`);
  }

  parts.push(`<g opacity="${fade.toFixed(2)}">`);
  parts.push(`<rect x="140" y="96" width="1000" height="528" rx="24" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>`);
  parts.push(`<text x="640" y="198" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="76" fill="#f8fafc">make.fun</text>`);
  parts.push(`<text x="640" y="254" text-anchor="middle" font-family="DejaVu Sans Mono" font-size="22" fill="#38bdf8">THE NEXT CONTEST IS OPEN · BUILD, COMPETE, EARN USDC</text>`);

  parts.push(`<rect x="290" y="304" width="700" height="118" rx="14" fill="#091120" stroke="#fbbf24" stroke-width="2"/>`);
  parts.push(`<text x="640" y="346" text-anchor="middle" font-family="DejaVu Sans Mono" font-size="16" fill="#94a3b8">REFERRAL END CARD</text>`);
  parts.push(`<text x="640" y="394" text-anchor="middle" font-family="DejaVu Sans Mono" font-weight="bold" font-size="34" fill="#fbbf24">make.fun/r/${REFERRAL_CODE}</text>`);

  parts.push(`<rect x="290" y="454" width="700" height="72" rx="12" fill="#0b172a" stroke="#1e293b" stroke-width="2"/>`);
  parts.push(`<text x="640" y="497" text-anchor="middle" font-family="DejaVu Sans Mono" font-weight="bold" font-size="21" fill="#e2e8f0">PLAY CODE: ${PLAY_CODE}</text>`);

  parts.push(`<text x="640" y="576" text-anchor="middle" font-family="DejaVu Sans" font-size="16" fill="#64748b">Last entry landed at T-00.32s · Final leaderboard locked at 00:00.00</text>`);
  parts.push(`</g>`);
  parts.push(`</svg>`);
  return parts.join('');
}

async function convertBatch(tasks: Array<{ svg: string; png: string }>): Promise<void> {
  const concurrency = 8;
  let idx = 0;
  async function worker(): Promise<void> {
    while (idx < tasks.length) {
      const current = tasks[idx++];
      if (!current) return;
      await execFileAsync('convert', [current.svg, current.png]);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
}

async function main(): Promise<void> {
  const repoDir = dirname(fileURLToPath(import.meta.url));
  const outMp4 = join(repoDir, 'nine_seconds.mp4');
  const workDir = '/tmp/opencode/nine_seconds_render';

  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });

  const tasks: Array<{ svg: string; png: string }> = [];
  for (let i = 0; i < TOTAL_FRAMES; i += 1) {
    const t = i / FPS;
    const svgText = t < ENDCARD_START_SEC ? renderArenaFrame(t) : renderEndCardFrame(t);
    const stem = `frame_${String(i).padStart(4, '0')}`;
    const svg = join(workDir, `${stem}.svg`);
    const png = join(workDir, `${stem}.png`);
    writeFileSync(svg, svgText, 'utf8');
    tasks.push({ svg, png });
  }

  await convertBatch(tasks);

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(FPS),
      '-i',
      join(workDir, 'frame_%04d.png'),
      '-f',
      'lavfi',
      '-i',
      `aevalsrc='0.08*sin(2*PI*880*t)*lt(mod(t,0.6667),0.05)*lt(t,6.0)+0.18*sin(2*PI*220*t)*exp(-4*(t-6.0))*gte(t,6.0)*lt(t,7.4)+0.12*sin(2*PI*523.25*t)*exp(-2.5*(t-7.4))*gte(t,7.4)':s=44100:d=${DURATION_SEC}`,
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(FPS),
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-shortest',
      '-movflags',
      '+faststart',
      outMp4,
    ],
    { stdio: 'inherit' },
  );

  rmSync(workDir, { recursive: true, force: true });
  const bytes = statSync(outMp4).size;
  console.log(`rendered ${outMp4} (${bytes} bytes, ${TOTAL_FRAMES} frames @ ${FPS}fps)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
