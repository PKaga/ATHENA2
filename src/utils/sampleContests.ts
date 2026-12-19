import {
  BandId,
  ContestDataset,
  ContestMeta,
  LoggerFormat,
  QsoRecord,
} from '../types/contest';
import { buildContestDataset, formatUtcTimestamp } from './n1mmParser';

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREFIXES = ['K', 'JA', 'DL', 'G', 'UA', 'VE', 'PY', 'VK', 'F', 'I', 'EA', 'OH', 'SM', 'SP'];
const OPS = ['DL1ABC', 'DL2XYZ', 'DK4OP'];

function generateContest(
  id: string,
  contestNr: number,
  contestName: string,
  startIso: string,
  hoursSpan: number,
  seed: number,
  rateMultiplier: number,
  sourceName: string,
  sourceFormat: LoggerFormat,
  modeLabel = 'CW'
): ContestDataset {
  const rng = mulberry32(seed);
  const startMs = Date.parse(startIso);
  const qsos: QsoRecord[] = [];
  let seq = 0;

  for (let h = 0; h < hoursSpan; h++) {
    const utcHr = h % 24;
    const isSleepGap = h >= 24 && utcHr >= 0 && utcHr <= 4;

    const bandRates: Record<BandId, number> = {
      '28': utcHr >= 8 && utcHr <= 15 ? 24 : 1,
      '21': utcHr >= 7 && utcHr <= 17 ? 26 : 3,
      '14': utcHr >= 5 && utcHr <= 20 ? 28 : 9,
      '7': utcHr >= 19 || utcHr <= 6 ? 25 : 4,
      '3.5': utcHr >= 20 || utcHr <= 5 ? 22 : 1,
      '1.8': utcHr >= 21 || utcHr <= 4 ? 7 : 0,
    };

    (Object.keys(bandRates) as BandId[]).forEach((band) => {
      let base = bandRates[band] * rateMultiplier;
      if (isSleepGap) base = base * 0.08;
      if (band === '28' && (h === 12 || h === 36)) base += 28;
      if (band === '14' && (h === 7 || h === 19 || h === 31)) base += 22;
      if (band === '3.5' && (h === 0 || h === 19)) base += 24;

      const count = Math.max(0, Math.round(base + (rng() - 0.45) * Math.max(3, base * 0.6)));
      for (let i = 0; i < count; i++) {
        const tsMs = startMs + h * 3600_000 + Math.floor(rng() * 3590) * 1000;
        const pfx = PREFIXES[Math.floor(rng() * PREFIXES.length)];
        const suffix =
          String.fromCharCode(65 + Math.floor(rng() * 26)) +
          String.fromCharCode(65 + Math.floor(rng() * 26));
        const call = `${pfx}${1 + Math.floor(rng() * 9)}${suffix}`;
        const pts = ['K', 'JA', 'PY', 'VK', 'VE'].includes(pfx) ? 3 : 1;
        const m1 = rng() < 0.09 ? 1 : 0;
        const m2 = rng() < 0.05 ? 1 : 0;
        const bandBaseFreq = Number(band) * 1000;

        qsos.push({
          id: `${id}-${seq++}`,
          ts: formatUtcTimestamp(tsMs),
          timestampMs: tsMs,
          band,
          call,
          mode: modeLabel,
          freq: Math.round((bandBaseFreq + 12 + rng() * 55) * 10) / 10,
          points: pts,
          mults: m1 + m2,
          operator: OPS[Math.floor(rng() * OPS.length)],
          country: pfx,
          isRun: rng() < 0.72,
        });
      }
    });
  }

  const tag = sourceFormat === 'dxlog' ? 'DXLog' : sourceFormat === 'wintest' ? 'Win-Test' : 'N1MM+';
  const meta: ContestMeta = {
    id,
    contestNr,
    contestName,
    startDate: startIso.slice(0, 10),
    sourceName,
    sourceFormat,
    label: `${startIso.slice(0, 10)} ${contestName} (${tag})`,
  };
  return buildContestDataset(qsos, meta);
}

export function createInitialSampleDatasets(): ContestDataset[] {
  const cqww2026N1mm = generateContest(
    'cqww2026.s3db::1',
    1,
    'CQWWCW',
    '2026-11-28T00:00:00Z',
    42,
    20261128,
    0.85,
    'cqww2026.s3db',
    'n1mm'
  );
  const cqww2025N1mm = generateContest(
    'cqww2025.s3db::1',
    1,
    'CQWWCW',
    '2025-11-29T00:00:00Z',
    48,
    20251129,
    0.78,
    'cqww2025.s3db',
    'n1mm'
  );
  const wpx2026N1mm = generateContest(
    'cqww2026.s3db::2',
    2,
    'CQWPXCW',
    '2026-05-30T00:00:00Z',
    36,
    20260530,
    0.72,
    'cqww2026.s3db',
    'n1mm'
  );

  // DXLog.net (.dxn) sample contest logs
  const cqww2026Dxlog = generateContest(
    'cqww2026.dxn::1',
    1,
    'CQWWCW',
    '2026-11-28T00:00:00Z',
    42,
    77312026,
    0.92,
    'cqww2026.dxn',
    'dxlog'
  );
  const cqww2025Dxlog = generateContest(
    'cqww2025.dxn::1',
    1,
    'CQWWCW',
    '2025-11-29T00:00:00Z',
    48,
    77312025,
    0.81,
    'cqww2025.dxn',
    'dxlog'
  );
  const ssb2026Dxlog = generateContest(
    'cqwwssb2026.dxn::1',
    1,
    'CQWWSSB',
    '2026-10-24T00:00:00Z',
    44,
    77311024,
    0.88,
    'cqwwssb2026.dxn',
    'dxlog',
    'SSB'
  );

  // Win-Test (.adi / .log / .csv) sample contest logs
  const cqww2026WinTest = generateContest(
    'cqww2026.adi::1',
    1,
    'CQWWCW',
    '2026-11-28T00:00:00Z',
    42,
    99142026,
    0.89,
    'cqww2026.adi',
    'wintest'
  );
  const cqww2025WinTest = generateContest(
    'cqww2025.adi::1',
    1,
    'CQWWCW',
    '2025-11-29T00:00:00Z',
    48,
    99142025,
    0.83,
    'cqww2025.adi',
    'wintest'
  );
  const rtty2025WinTest = generateContest(
    'cqwwrtty2025.log::1',
    1,
    'CQWWRTTY',
    '2025-09-27T00:00:00Z',
    40,
    99140927,
    0.76,
    'cqwwrtty2025.log',
    'wintest',
    'RTTY'
  );

  return [
    cqww2026N1mm,
    cqww2025N1mm,
    wpx2026N1mm,
    cqww2026Dxlog,
    cqww2025Dxlog,
    ssb2026Dxlog,
    cqww2026WinTest,
    cqww2025WinTest,
    rtty2025WinTest,
  ];
}

export function generateSimulatedLiveQso(dataset: ContestDataset): QsoRecord {
  const lastTs = dataset.qsos.length
    ? dataset.qsos[dataset.qsos.length - 1].timestampMs
    : dataset.startMs;
  const nextTs = lastTs + (18 + Math.floor(Math.random() * 45)) * 1000;
  const activeBands: BandId[] = ['28', '21', '14', '7', '3.5'];
  const band = activeBands[Math.floor(Math.random() * activeBands.length)];
  const pfx = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
  const call = `${pfx}${1 + Math.floor(Math.random() * 9)}${String.fromCharCode(
    65 + Math.floor(Math.random() * 26)
  )}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;
  const pts = ['K', 'JA', 'PY', 'VK', 'VE'].includes(pfx) ? 3 : 1;
  const mults = Math.random() < 0.14 ? 1 : 0;

  return {
    id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: formatUtcTimestamp(nextTs),
    timestampMs: nextTs,
    band,
    call,
    mode: dataset.meta.contestName.includes('SSB') ? 'SSB' : 'CW',
    freq: Math.round((Number(band) * 1000 + 15 + Math.random() * 45) * 10) / 10,
    points: pts,
    mults,
    operator: OPS[Math.floor(Math.random() * OPS.length)],
    country: pfx,
    isRun: Math.random() < 0.75,
  };
}
