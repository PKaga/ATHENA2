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
    if ((num >= 1.8 && num <= 2.0) || num === 160 || (num >= 1800 && num <= 2000)) return '1.8';
    if ((num >= 3.5 && num <= 4.0) || num === 80 || (num >= 3500 && num <= 4000)) return '3.5';
    if ((num >= 7.0 && num <= 7.3) || num === 40 || (num >= 7000 && num <= 7300)) return '7';
    if ((num >= 14.0 && num <= 14.35) || num === 20 || (num >= 14000 && num <= 14350)) return '14';
    if ((num >= 21.0 && num <= 21.45) || num === 15 || (num >= 21000 && num <= 21450)) return '21';
    if ((num >= 28.0 && num <= 29.7) || num === 10 || (num >= 28000 && num <= 29700)) return '28';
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

function guessPrefix(call: string): string {
  const core = call.split('/')[0];
  const m = /^([A-Z]{1,2}\d?|[0-9][A-Z])/.exec(core);
  return m ? m[1] : core.slice(0, 2);
}

function parseCompactDateTime(dateStr: string, timeStr: string): number | null {
  const d = dateStr.trim();
  const t = timeStr.trim().replace(':', '');
  if (/^\d{8}$/.test(d)) {
    const padded = (t + '0000').slice(0, 6);
    const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${padded.slice(0, 2)}:${padded.slice(2, 4)}:${padded.slice(4, 6)}Z`;
    const parsed = Date.parse(iso);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const padded = t.length === 4 ? `${t.slice(0, 2)}:${t.slice(2, 4)}:00` : t.length === 6 ? `${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4, 6)}` : timeStr.trim();
  return parseTimestamp(`${d} ${padded}`);
}

export function parseWinTestText(text: string, fileName: string): ContestDataset[] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.wt4') || lower.endsWith('.wtb')) {
    throw new Error(
      'Win-Test .wt4/.wtb files are proprietary binary logs. Export via File -> Create log files (MAKELOG) to ADIF (.adi), Cabrillo (.log/.cbr), or CSV (.csv) to load.'
    );
  }

  const baseName = fileName.replace(/\.(adi|adif|log|cbr|csv|txt)$/i, '');
  let contestName = baseName;
  const qsos: QsoRecord[] = [];
  const seenMults = new Set<string>();
  const upperText = text.toUpperCase();

  if (upperText.includes('<EOH>') || upperText.includes('<EOR>') || upperText.includes('<QSO_DATE')) {
    // ADIF format
    const eohMatch = /<EOH>/i.exec(text);
    const header = eohMatch ? text.slice(0, eohMatch.index) : '';
    const body = eohMatch ? text.slice(eohMatch.index + 5) : text;

    const cidMatch = /<CONTEST_ID(?::\d+)?>([^<]+)/i.exec(header);
    if (cidMatch && cidMatch[1].trim()) {
      contestName = cidMatch[1].trim();
    }

    const records = body.split(/<EOR>/i);
    const tagRe = /<([A-Za-z0-9_]+)(?::(\d+)(?::[A-Za-z])?)?>/g;
    let idx = 0;

    for (const rec of records) {
      if (!rec.trim()) continue;
      const fields: Record<string, string> = {};
      let m: RegExpExecArray | null;
      tagRe.lastIndex = 0;
      while ((m = tagRe.exec(rec)) !== null) {
        const key = m[1].toUpperCase();
        const lenStr = m[2];
        const valStart = tagRe.lastIndex;
        let val = '';
        if (lenStr) {
          const len = Number.parseInt(lenStr, 10);
          val = rec.slice(valStart, valStart + len).trim();
          tagRe.lastIndex = valStart + len;
        } else {
          const nextLt = rec.indexOf('<', valStart);
          val = (nextLt === -1 ? rec.slice(valStart) : rec.slice(valStart, nextLt)).trim();
        }
        fields[key] = val;
      }

      if (fields['CONTEST_ID'] && contestName === baseName) {
        contestName = fields['CONTEST_ID'];
      }
      const call = (fields['CALL'] || '').toUpperCase();
      const qdate = fields['QSO_DATE'] || '';
      const qtime = fields['TIME_ON'] || '0000';
      const tsMs = parseCompactDateTime(qdate, qtime);
      if (!call || tsMs === null) continue;

      const band = normalizeBand(fields['BAND'] || fields['FREQ'] || '14');
      const freqMhz = Number.parseFloat(fields['FREQ'] || '0') || 0;
      const ptsRaw = fields['APP_WINTEST_POINTS'] || fields['POINTS'] || fields['QSO_PTS'];
      const points = ptsRaw ? Number.parseInt(ptsRaw, 10) || 2 : 2;
      const pfx = (fields['COUNTRY'] || fields['DXCC'] || guessPrefix(call)).toUpperCase();
      const multRaw = fields['APP_WINTEST_MULT'] ?? fields['MULT1'];
      let mults = 0;
      if (multRaw !== undefined) {
        mults = isTruthyMult(multRaw);
      } else {
        const mk = `${band}:${pfx}`;
        if (!seenMults.has(mk)) {
          seenMults.add(mk);
          mults = 1;
        }
      }

      qsos.push({
        id: `${fileName}-wt-${idx++}`,
        ts: formatUtcTimestamp(tsMs),
        timestampMs: tsMs,
        band,
        call,
        mode: (fields['MODE'] || 'CW').toUpperCase(),
        freq: freqMhz * 1000,
        points,
        mults,
        operator: (fields['OPERATOR'] || 'OP1').toUpperCase(),
        country: pfx,
        isRun: true,
      });
    }
  } else if (upperText.includes('QSO:') && (upperText.includes('START-OF-LOG:') || upperText.includes('CONTEST:'))) {
    // Cabrillo format
    let idx = 0;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.toUpperCase().startsWith('CONTEST:')) {
        const cname = line.slice(8).trim();
        if (cname) contestName = cname;
        continue;
      }
      if (!line.toUpperCase().startsWith('QSO:')) continue;
      const parts = line.split(/\s+/);
      if (parts.length < 9) continue;
      const [, freqRaw, mode, dateS, timeS, myCall, , , theirCall] = parts;
      const tsMs = parseCompactDateTime(dateS, timeS);
      if (tsMs === null || !theirCall) continue;
      const band = normalizeBand(freqRaw);
      const pfx = guessPrefix(theirCall.toUpperCase());
      const mk = `${band}:${pfx}`;
      let mults = 0;
      if (!seenMults.has(mk)) {
        seenMults.add(mk);
        mults = 1;
      }
      qsos.push({
        id: `${fileName}-wt-${idx++}`,
        ts: formatUtcTimestamp(tsMs),
        timestampMs: tsMs,
        band,
        call: theirCall.toUpperCase(),
        mode: mode.toUpperCase(),
        freq: Number.parseFloat(freqRaw) || 0,
        points: 2,
        mults,
        operator: myCall.toUpperCase(),
        country: pfx,
        isRun: true,
      });
    }
  } else {
    // CSV / TXT delimited export
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length > 0) {
      const sample = lines.slice(0, 5).join('\n');
      const delim =
        (sample.match(/;/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0)
          ? ';'
          : (sample.match(/\t/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0)
          ? '\t'
          : ',';
      const rows = lines.map((l) => l.split(delim).map((c) => c.trim().replace(/^"|"$/g, '')));
      const header = rows[0].map((c) => c.toLowerCase());
      const hasHeader = header.some((h) => ['call', 'callsign', 'date', 'time', 'band', 'freq'].includes(h));
      const dataRows = hasHeader ? rows.slice(1) : rows;
      const findCol = (...names: string[]) => header.findIndex((h) => names.includes(h));

      let idx = 0;
      for (const r of dataRows) {
        const iDate = hasHeader ? Math.max(0, findCol('date', 'qso_date', 'qsodate')) : 0;
        const iTime = hasHeader ? Math.max(1, findCol('time', 'utc', 'time_on')) : 1;
        const iBand = hasHeader ? Math.max(2, findCol('band', 'freq', 'frequency')) : 2;
        const iMode = hasHeader ? Math.max(3, findCol('mode')) : 3;
        const iCall = hasHeader ? Math.max(4, findCol('call', 'callsign')) : 4;
        const iPts = hasHeader ? findCol('points', 'pts') : r.length > 7 ? 7 : -1;
        const iMult = hasHeader ? findCol('mult', 'mult1', 'ismult') : r.length > 8 ? 8 : -1;
        const iOp = hasHeader ? findCol('operator', 'op') : r.length > 9 ? 9 : -1;

        const tsMs = parseCompactDateTime(r[iDate] || '', r[iTime] || '0000');
        const call = (r[iCall] || '').toUpperCase();
        if (tsMs === null || !call) continue;

        const band = normalizeBand(r[iBand] || '14');
        const pfx = guessPrefix(call);
        let mults = 0;
        if (iMult >= 0 && r[iMult] !== undefined) {
          mults = isTruthyMult(r[iMult]);
        } else {
          const mk = `${band}:${pfx}`;
          if (!seenMults.has(mk)) {
            seenMults.add(mk);
            mults = 1;
          }
        }
        const points = iPts >= 0 && r[iPts] ? Number.parseInt(r[iPts], 10) || 2 : 2;
        qsos.push({
          id: `${fileName}-wt-${idx++}`,
          ts: formatUtcTimestamp(tsMs),
          timestampMs: tsMs,
          band,
          call,
          mode: (r[iMode] || 'CW').toUpperCase(),
          freq: 0,
          points,
          mults,
          operator: (iOp >= 0 && r[iOp] ? r[iOp] : 'OP1').toUpperCase(),
          country: pfx,
          isRun: true,
        });
      }
    }
  }

  const startDate = qsos.length > 0 ? qsos[0].ts.slice(0, 10) : 'Win-Test';
  const meta: ContestMeta = {
    id: `${fileName}::wintest::1`,
    contestNr: 1,
    contestName,
    startDate,
    sourceName: fileName,
    sourceFormat: 'wintest',
    label: `${startDate} ${contestName} (Win-Test)`,
  };
  return [buildContestDataset(qsos, meta)];
}

export async function parseContestFileBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  preferredFormat?: LoggerFormat
): Promise<{ format: LoggerFormat; datasets: ContestDataset[] }> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.wt4') || lower.endsWith('.wtb')) {
    throw new Error(
      'Win-Test .wt4/.wtb files are proprietary binary logs. Export via File -> Create log files (MAKELOG) to ADIF (.adi), Cabrillo (.log/.cbr), or CSV (.csv) to load.'
    );
  }
  if (
    lower.endsWith('.adi') ||
    lower.endsWith('.adif') ||
    lower.endsWith('.log') ||
    lower.endsWith('.cbr') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.txt')
  ) {
    const text = new TextDecoder('utf-8').decode(buffer);
    return {
      format: 'wintest',
      datasets: parseWinTestText(text, fileName),
    };
  }
  return parseContestSqliteBuffer(buffer, fileName, preferredFormat);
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
