import initSqlJs, { Database } from 'sql.js';
import {
  BAND_ORDER,
  BandId,
  ContestDataset,
  ContestMeta,
  HourlyBucket,
  LoggerFormat,
  MetricType,
  QsoRecord,
} from '../types/contest';

let sqlPromise: ReturnType<typeof initSqlJs> | null = null;

function getSql() {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  }
  return sqlPromise;
}

export function normalizeBand(raw: unknown): BandId {
  const s = String(raw ?? '').trim().replace(',', '.').toUpperCase();
  const num = Number.parseFloat(s);
  if (!Number.isNaN(num)) {
    if (num === 1.8 || num === 160 || (num >= 1800 && num <= 2000)) return '1.8';
    if (num === 3.5 || num === 80 || (num >= 3500 && num <= 4000)) return '3.5';
    if (num === 7 || num === 40 || (num >= 7000 && num <= 7300)) return '7';
    if (num === 14 || num === 20 || (num >= 14000 && num <= 14350)) return '14';
    if (num === 21 || num === 15 || (num >= 21000 && num <= 21450)) return '21';
    if (num === 28 || num === 10 || (num >= 28000 && num <= 29700)) return '28';
  }
  if (s === '160M') return '1.8';
  if (s === '80M') return '3.5';
  if (s === '40M') return '7';
  if (s === '20M') return '14';
  if (s === '15M') return '21';
  if (s === '10M') return '28';
  return '14';
}

export function formatUtcHourLabel(ms: number): string {
  const d = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(d.getUTCDate()).padStart(2, '0');
  const mon = months[d.getUTCMonth()];
  const hr = String(d.getUTCHours()).padStart(2, '0');
  return `${day}-${mon}-${hr}:00`;
}

export function formatUtcTimestamp(ms: number): string {
  const d = new Date(ms);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function parseTimestamp(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    // Handle .NET ticks or Unix seconds
    if (raw > 600_000_000_000_000_000) {
      const unixMs = (raw - 621355968000000000) / 10000;
      return Number.isFinite(unixMs) ? unixMs : null;
    }
    if (raw > 1_000_000_000 && raw < 10_000_000_000) {
      return raw * 1000;
    }
    if (raw >= 1_000_000_000_000) {
      return raw;
    }
  }
  const s = String(raw).trim();
  // Handle DD.MM.YYYY HH:MM:SS
  const euMatch = /^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}:\d{2}(?::\d{2})?)/.exec(s);
  if (euMatch) {
    const parsed = Date.parse(`${euMatch[3]}-${euMatch[2]}-${euMatch[1]}T${euMatch[4]}Z`);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const normalized = s.replace(' ', 'T');
  const iso = normalized.endsWith('Z') ? normalized : `${normalized}Z`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

function isTruthyMult(val: unknown): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val > 0 ? 1 : 0;
  const s = String(val).trim().toLowerCase();
  if (s === '' || s === '0' || s === 'false' || s === 'no' || s === 'none') return 0;
  return 1;
}

export function buildContestDataset(qsos: QsoRecord[], meta: ContestMeta): ContestDataset {
  const emptyBands = {} as Record<BandId, HourlyBucket[]>;
  for (const b of BAND_ORDER) {
    emptyBands[b] = [];
  }

  if (qsos.length === 0) {
    return {
      meta,
      qsos: [],
      startMs: Date.now(),
      endMs: Date.now() + 3600_000,
      bands: [],
      hourlyByBand: emptyBands,
      hourlyTotal: [],
    };
  }

  const sorted = [...qsos].sort((a, b) => a.timestampMs - b.timestampMs);
  const firstHour = Math.floor(sorted[0].timestampMs / 3600_000) * 3600_000;
  const lastHour = Math.floor(sorted[sorted.length - 1].timestampMs / 3600_000) * 3600_000;
  const totalHours = Math.max(1, Math.round((lastHour - firstHour) / 3600_000) + 1);

  const presentBandSet = new Set<BandId>();
  for (const q of sorted) presentBandSet.add(q.band);
  const bands = BAND_ORDER.filter((b) => presentBandSet.has(b));

  const createEmptySeries = (): HourlyBucket[] =>
    Array.from({ length: totalHours }, (_, i) => {
      const hourMs = firstHour + i * 3600_000;
      return {
        hourIndex: i,
        hourMs,
        hourLabel: formatUtcHourLabel(hourMs),
        qsos: 0,
        points: 0,
        mults: 0,
        score: 0,
        accQsos: 0,
        accPoints: 0,
        accMults: 0,
        accScore: 0,
      };
    });

  const hourlyTotal = createEmptySeries();
  const hourlyByBand = {} as Record<BandId, HourlyBucket[]>;
  for (const b of BAND_ORDER) {
    hourlyByBand[b] = createEmptySeries();
  }

  for (const q of sorted) {
    const idx = Math.max(
      0,
      Math.min(totalHours - 1, Math.floor((q.timestampMs - firstHour) / 3600_000))
    );
    hourlyTotal[idx].qsos += 1;
    hourlyTotal[idx].points += q.points;
    hourlyTotal[idx].mults += q.mults;

    const bb = hourlyByBand[q.band][idx];
    bb.qsos += 1;
    bb.points += q.points;
    bb.mults += q.mults;
  }

  const finalizeAccumulation = (series: HourlyBucket[]) => {
    let aq = 0;
    let ap = 0;
    let am = 0;
    let prevScore = 0;
    for (const bk of series) {
      aq += bk.qsos;
      ap += bk.points;
      am += bk.mults;
      bk.accQsos = aq;
      bk.accPoints = ap;
      bk.accMults = am;
      bk.accScore = ap * Math.max(1, am);
      bk.score = Math.max(0, bk.accScore - prevScore);
      prevScore = bk.accScore;
    }
  };

  finalizeAccumulation(hourlyTotal);
  for (const b of BAND_ORDER) {
    finalizeAccumulation(hourlyByBand[b]);
  }

  return {
    meta,
    qsos: sorted,
    startMs: firstHour,
    endMs: lastHour + 3600_000,
    bands,
    hourlyByBand,
    hourlyTotal,
  };
}

export function getBucketHourlyValue(b: HourlyBucket, metric: MetricType): number {
  if (metric === 'QSOs') return b.qsos;
  if (metric === 'Points') return b.points;
  if (metric === 'Multipliers') return b.mults;
  return b.score;
}

export function getBucketAccValue(b: HourlyBucket, metric: MetricType): number {
  if (metric === 'QSOs') return b.accQsos;
  if (metric === 'Points') return b.accPoints;
  if (metric === 'Multipliers') return b.accMults;
  return b.accScore;
}

export function getDatasetTotal(ds: ContestDataset, metric: MetricType, band: BandId | 'ALL' = 'ALL'): number {
  const series = band === 'ALL' ? ds.hourlyTotal : ds.hourlyByBand[band];
  if (!series || series.length === 0) return 0;
  return getBucketAccValue(series[series.length - 1], metric);
}

function parseDxlogDatabase(db: Database, tableMap: Map<string, string>, fileName: string): ContestDataset[] {
  const qsoTable = tableMap.get('QSO') ?? tableMap.get('QSOS');
  if (!qsoTable) {
    throw new Error('DXLog database does not contain a QSO or QSOs table.');
  }

  const colRes = db.exec(`PRAGMA table_info(${qsoTable})`);
  const cols = new Map<string, string>();
  for (const r of colRes[0]?.values ?? []) {
    cols.set(String(r[1]).toLowerCase(), String(r[1]));
  }
  const pick = (candidates: string[], fallback = "''") => {
    for (const c of candidates) {
      if (cols.has(c)) return cols.get(c)!;
    }
    return fallback;
  };

  const tsCol = pick(['qsotime', 'timestamp', 'ts', 'datetime', 'date']);
  const timeExtra = pick(['time'], 'NULL');
  const bandCol = pick(['band', 'freq'], "'14'");
  const callCol = pick(['callsign', 'call'], "''");
  const modeCol = pick(['mode'], "'CW'");
  const ptsCol = pick(['points', 'pts'], '1');
  const m1Col = pick(['mult1', 'ismult1', 'm1', 'ismultiplier1'], '0');
  const m2Col = pick(['mult2', 'ismult2', 'm2', 'ismultiplier2'], '0');
  const m3Col = pick(['mult3', 'ismult3', 'm3', 'ismultiplier3'], '0');
  const opCol = pick(['operator', 'op', 'opcall'], "'OP1'");
  const freqCol = pick(['freq', 'frequency'], '0');
  const pfxCol = pick(['dxcc', 'countryprefix', 'country'], "''");
  const runCol = pick(['run', 'isrun', 'isrunqso'], '1');

  let contestName = fileName.replace(/\.(dxn|db|sqlite)$/i, '');
  for (const metaKey of ['CONTEST', 'INFO', 'HEADER', 'PROPERTIES', 'CONFIG']) {
    const mtbl = tableMap.get(metaKey);
    if (!mtbl) continue;
    const mColsRes = db.exec(`PRAGMA table_info(${mtbl})`);
    const mCols = new Map<string, string>();
    for (const r of mColsRes[0]?.values ?? []) {
      mCols.set(String(r[1]).toLowerCase(), String(r[1]));
    }
    const nameCol = mCols.get('contestname') ?? mCols.get('contest') ?? mCols.get('name');
    if (nameCol) {
      const crow = db.exec(`SELECT ${nameCol} FROM ${mtbl} LIMIT 1`);
      const val = crow[0]?.values?.[0]?.[0];
      if (val) {
        contestName = String(val);
        break;
      }
    } else if (mCols.has('key') && mCols.has('value')) {
      const crow = db.exec(
        `SELECT ${mCols.get('value')} FROM ${mtbl} WHERE lower(${mCols.get('key')}) IN ('contest','contestname','name') LIMIT 1`
      );
      const val = crow[0]?.values?.[0]?.[0];
      if (val) {
        contestName = String(val);
        break;
      }
    }
  }

  const qRes = db.exec(
    `SELECT ${tsCol}, ${timeExtra}, ${bandCol}, ${callCol}, ${modeCol}, ${ptsCol}, ${m1Col}, ${m2Col}, ${m3Col}, ${opCol}, ${freqCol}, ${pfxCol}, ${runCol} FROM ${qsoTable} ORDER BY ${tsCol} ASC`
  );

  const qsos: QsoRecord[] = [];
  let rowIdx = 0;
  for (const r of qRes[0]?.values ?? []) {
    const rawTs = r[1] && !String(r[0]).includes(' ') ? `${r[0]} ${r[1]}` : r[0];
    const tsMs = parseTimestamp(rawTs);
    if (tsMs === null) continue;
    const mults = isTruthyMult(r[6]) + isTruthyMult(r[7]) + isTruthyMult(r[8]);
    qsos.push({
      id: `${fileName}-dxlog-${rowIdx++}`,
      ts: formatUtcTimestamp(tsMs),
      timestampMs: tsMs,
      band: normalizeBand(r[2]),
      call: String(r[3] ?? '').trim().toUpperCase(),
      mode: String(r[4] ?? 'CW').trim().toUpperCase(),
      points: Number(r[5] ?? 1) || 0,
      mults,
      operator: String(r[9] ?? 'OP1').trim().toUpperCase() || 'OP1',
      freq: Number(r[10] ?? 0) || 0,
      country: String(r[11] ?? '').trim().toUpperCase(),
      isRun: isTruthyMult(r[12]) === 1,
    });
  }

  const startDate = qsos.length > 0 ? qsos[0].ts.slice(0, 10) : 'DXLog';
  const meta: ContestMeta = {
    id: `${fileName}::dxlog::1`,
    contestNr: 1,
    contestName,
    startDate,
    sourceName: fileName,
    sourceFormat: 'dxlog',
    label: `${startDate} ${contestName} (DXLog)`,
  };
  return [buildContestDataset(qsos, meta)];
}

export async function parseContestSqliteBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  preferredFormat?: LoggerFormat
): Promise<{ format: LoggerFormat; datasets: ContestDataset[] }> {
  const SQL = await getSql();
  const db: Database = new SQL.Database(new Uint8Array(buffer));

  try {
    const tablesRes = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
    const tableMap = new Map<string, string>();
    for (const row of tablesRes[0]?.values ?? []) {
      tableMap.set(String(row[0]).toUpperCase(), String(row[0]));
    }

    const hasN1mm = tableMap.has('DXLOG');
    const hasDxlog = tableMap.has('QSO') || tableMap.has('QSOS');

    if (hasDxlog && (!hasN1mm || preferredFormat === 'dxlog')) {
      return {
        format: 'dxlog',
        datasets: parseDxlogDatabase(db, tableMap, fileName),
      };
    }

    if (!hasN1mm) {
      throw new Error(
        'Selected SQLite file does not contain N1MM+ (DXLOG) or DXLog (QSO) tables.'
      );
    }

    const dxColsRes = db.exec('PRAGMA table_info(DXLOG)');
    const dxCols = new Set<string>(
      (dxColsRes[0]?.values ?? []).map((row) => String(row[1]).toLowerCase())
    );

    const contestRows: Array<{ nr: number; name: string; startDate: string }> = [];
    if (tableMap.has('CONTESTINSTANCE')) {
      const ciColsRes = db.exec('PRAGMA table_info(CONTESTINSTANCE)');
      const ciCols = new Set<string>(
        (ciColsRes[0]?.values ?? []).map((row) => String(row[1]).toLowerCase())
      );
      const nrCol = ciCols.has('contestnr') ? 'ContestNR' : 'ContestId';
      const nameCol = ciCols.has('contestname') ? 'ContestName' : 'Name';
      const dateCol = ciCols.has('startdate') ? `c.StartDate` : `MIN(d.TS)`;
      const res = db.exec(`
        SELECT DISTINCT c.${nrCol}, c.${nameCol}, ${dateCol}
        FROM ContestInstance c
        INNER JOIN DXLOG d ON d.ContestNR = c.${nrCol}
        GROUP BY c.${nrCol}, c.${nameCol}
        ORDER BY ${dateCol} DESC
      `);
      for (const r of res[0]?.values ?? []) {
        contestRows.push({
          nr: Number(r[0]),
          name: String(r[1] ?? `Contest ${r[0]}`),
          startDate: String(r[2] ?? ''),
        });
      }
    } else {
      const res = db.exec(`
        SELECT ContestNR, COALESCE(ContestName, 'Contest ' || ContestNR), MIN(TS)
        FROM DXLOG
        GROUP BY ContestNR
        ORDER BY MIN(TS) DESC
      `);
      for (const r of res[0]?.values ?? []) {
        contestRows.push({
          nr: Number(r[0]),
          name: String(r[1] ?? `Contest ${r[0]}`),
          startDate: String(r[2] ?? ''),
        });
      }
    }

    const selectFields = [
      'TS',
      'Band',
      'Call',
      'Mode',
      'Points',
      dxCols.has('ismultiplier1') ? 'IsMultiplier1' : '0',
      dxCols.has('ismultiplier2') ? 'IsMultiplier2' : '0',
      dxCols.has('ismultiplier3') ? 'IsMultiplier3' : '0',
      dxCols.has('operator') ? 'Operator' : "''",
      dxCols.has('freq') ? 'Freq' : '0',
      dxCols.has('countryprefix') ? 'CountryPrefix' : "''",
      dxCols.has('isrunqso') ? 'IsRunQSO' : '1',
    ];

    const datasets: ContestDataset[] = [];
    for (const c of contestRows) {
      const qRes = db.exec(
        `SELECT ${selectFields.join(', ')} FROM DXLOG WHERE ContestNR = ${Number(c.nr)} ORDER BY TS ASC`
      );
      const qsos: QsoRecord[] = [];
      let rowIdx = 0;
      for (const r of qRes[0]?.values ?? []) {
        const tsMs = parseTimestamp(r[0]);
        if (tsMs === null) continue;
        const mults =
          (Number(r[5]) > 0 ? 1 : 0) +
          (Number(r[6]) > 0 ? 1 : 0) +
          (Number(r[7]) > 0 ? 1 : 0);
        qsos.push({
          id: `${fileName}-${c.nr}-${rowIdx++}`,
          ts: formatUtcTimestamp(tsMs),
          timestampMs: tsMs,
          band: normalizeBand(r[1]),
          call: String(r[2] ?? '').trim().toUpperCase(),
          mode: String(r[3] ?? 'CW').trim().toUpperCase(),
          points: Number(r[4] ?? 0),
          mults,
          operator: String(r[8] ?? 'OP1').trim().toUpperCase() || 'OP1',
          freq: Number(r[9] ?? 0),
          country: String(r[10] ?? '').trim().toUpperCase(),
          isRun: Number(r[11] ?? 1) > 0,
        });
      }
      const datePart = c.startDate.slice(0, 10) || 'Contest';
      const meta: ContestMeta = {
        id: `${fileName}::${c.nr}`,
        contestNr: c.nr,
        contestName: c.name,
        startDate: c.startDate,
        sourceName: fileName,
        sourceFormat: 'n1mm',
        label: `${datePart} ${c.name} (N1MM+)`,
      };
      datasets.push(buildContestDataset(qsos, meta));
    }

    return { format: 'n1mm', datasets };
  } finally {
    db.close();
  }
}

export async function parseN1mmSqliteBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ContestDataset[]> {
  const { datasets } = await parseContestSqliteBuffer(buffer, fileName);
  return datasets;
}

export function parseN1mmUdpXml(xmlText: string): QsoRecord | null {
  if (!xmlText.includes('<contactinfo>')) return null;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'text/xml');
    const getVal = (tag: string, fallback = '') =>
      doc.querySelector(tag)?.textContent?.trim() || fallback;

    const tsRaw = getVal('timestamp');
    const tsMs = parseTimestamp(tsRaw) ?? Date.now();
    const m1 = getVal('ismultiplier1', '0') === '1' ? 1 : 0;
    const m2 = getVal('ismultiplier2', '0') === '1' ? 1 : 0;
    const m3 = getVal('ismultiplier3', '0') === '1' ? 1 : 0;

    return {
      id: `udp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: formatUtcTimestamp(tsMs),
      timestampMs: tsMs,
      band: normalizeBand(getVal('band', '14')),
      call: getVal('call', 'DL0DX').toUpperCase(),
      mode: getVal('mode', 'CW').toUpperCase(),
      freq: Number(getVal('rxfreq', '14025')) / 100,
      points: Number(getVal('points', '3')) || 1,
      mults: m1 + m2 + m3,
      operator: getVal('operator', 'DL1ABC').toUpperCase(),
      country: getVal('countryprefix', 'K').toUpperCase(),
      isRun: getVal('isrunqso', '1') === '1',
    };
  } catch {
    return null;
  }
}
