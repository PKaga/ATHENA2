import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, Play, Plus, Pause } from 'lucide-react';
import {
  BAND_ORDER,
  BandId,
  ContestDataset,
  MetricType,
  QsoRecord,
  ScalingConfig,
  ThemeColors,
} from '../types/contest';
import { getDatasetTotal } from '../utils/n1mmParser';
import { downloadPyQt5Bundle, PYTHON_FILES } from '../utils/downloadPyQt5';
import { AthenaChart } from './AthenaChart';

export const ComparisonView: React.FC<{
  current: ContestDataset;
  older: ContestDataset | null;
  metric: MetricType;
  goalTarget: number;
  scaling: ScalingConfig;
  theme: ThemeColors;
}> = ({ current, older, metric, goalTarget, scaling, theme }) => {
  const curTotal = getDatasetTotal(current, metric);
  const oldTotal = older ? getDatasetTotal(older, metric) : 0;
  const delta = curTotal - oldTotal;
  const pct = oldTotal > 0 ? (delta / oldTotal) * 100 : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Ongoing Contest</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {curTotal.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {current.meta.label} · {metric}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Older Comparison</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {older ? oldTotal.toLocaleString() : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {older ? older.meta.label : 'None selected'}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Net Variance</div>
          <div
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              delta >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {older ? `${delta >= 0 ? '+' : ''}${delta.toLocaleString()}` : '—'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {older ? `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% vs prior contest` : 'Select older contest'}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Peak Hourly Rate</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
            {Math.max(...current.hourlyTotal.map((b) => b.qsos), 0)} / hr
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {current.hourlyTotal.length} active hours logged
          </div>
        </div>
      </div>

      <AthenaChart
        windowLabel={`${current.meta.label} vs ${older ? older.meta.label : 'No comparison'}`}
        chartTitle={`ALL BANDS ACCUMULATED COMPARISON : ${metric}`}
        metric={metric}
        isTotal
        buckets={current.hourlyTotal}
        compBuckets={older?.hourlyTotal ?? []}
        compLabel={older?.meta.label ?? ''}
        goalTarget={goalTarget}
        scaling={scaling}
        theme={theme}
        height={320}
      />

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2.5 px-4 text-left font-semibold">Band</th>
              <th className="py-2.5 px-4 text-right font-semibold">Current ({metric})</th>
              <th className="py-2.5 px-4 text-right font-semibold">Older ({metric})</th>
              <th className="py-2.5 px-4 text-right font-semibold">Delta</th>
              <th className="py-2.5 px-4 text-right font-semibold">Change %</th>
              <th className="py-2.5 px-4 text-right font-semibold">Peak QSOs/hr</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums text-xs">
            {[...BAND_ORDER, 'ALL' as const].map((b) => {
              const curV = getDatasetTotal(current, metric, b);
              const oldV = older ? getDatasetTotal(older, metric, b) : 0;
              const d = curV - oldV;
              const p = oldV > 0 ? `${d >= 0 ? '+' : ''}${((d / oldV) * 100).toFixed(1)}%` : '—';
              const series = b === 'ALL' ? current.hourlyTotal : current.hourlyByBand[b];
              const peak = Math.max(...series.map((bk) => bk.qsos), 0);
              const isAll = b === 'ALL';
              return (
                <tr
                  key={b}
                  className={
                    isAll
                      ? 'bg-slate-50 dark:bg-slate-800/50 font-bold'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-2.5 px-4 text-left font-sans font-semibold text-slate-900 dark:text-slate-100">
                    {isAll ? 'All Bands Total' : `${b.replace('.', ',')} MHz`}
                  </td>
                  <td className="py-2.5 px-4 text-right">{curV.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right text-slate-600 dark:text-slate-400">
                    {older ? oldV.toLocaleString() : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right ${
                      !older
                        ? 'text-slate-400'
                        : d >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {older ? `${d >= 0 ? '+' : ''}${d.toLocaleString()}` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right">{p}</td>
                  <td className="py-2.5 px-4 text-right">{peak}/hr</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const OperatorView: React.FC<{
  dataset: ContestDataset;
}> = ({ dataset }) => {
  const opStats = useMemo(() => {
    const map = new Map<
      string,
      {
        qsos: number;
        points: number;
        mults: number;
        runCount: number;
        bands: Record<BandId, number>;
      }
    >();
    for (const q of dataset.qsos) {
      let entry = map.get(q.operator);
      if (!entry) {
        entry = {
          qsos: 0,
          points: 0,
          mults: 0,
          runCount: 0,
          bands: { '1.8': 0, '3.5': 0, '7': 0, '14': 0, '21': 0, '28': 0 },
        };
        map.set(q.operator, entry);
      }
      entry.qsos += 1;
      entry.points += q.points;
      entry.mults += q.mults;
      if (q.isRun) entry.runCount += 1;
      entry.bands[q.band] += 1;
    }
    return [...map.entries()].sort((a, b) => b[1].qsos - a[1].qsos);
  }, [dataset]);

  const totalQsos = Math.max(1, dataset.qsos.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Operator Performance & Band Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {dataset.meta.label} · {opStats.length} active operators · {dataset.qsos.length.toLocaleString()} total QSOs
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2.5 px-4 text-left font-semibold">Operator</th>
              <th className="py-2.5 px-4 text-right font-semibold">QSOs</th>
              <th className="py-2.5 px-4 text-right font-semibold">Share</th>
              <th className="py-2.5 px-4 text-right font-semibold">Points</th>
              <th className="py-2.5 px-4 text-right font-semibold">Multipliers</th>
              <th className="py-2.5 px-4 text-right font-semibold">Run Ratio</th>
              <th className="py-2.5 px-4 text-left font-semibold">Primary Band</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums text-xs">
            {opStats.map(([op, s]) => {
              const topBand = (Object.entries(s.bands) as Array<[BandId, number]>).sort(
                (a, b) => b[1] - a[1]
              )[0];
              return (
                <tr key={op} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 text-left font-bold text-slate-900 dark:text-slate-100">
                    {op}
                  </td>
                  <td className="py-2.5 px-4 text-right">{s.qsos.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right">
                    {((s.qsos / totalQsos) * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4 text-right">{s.points.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right">{s.mults.toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-right">
                    {((s.runCount / Math.max(1, s.qsos)) * 100).toFixed(0)}%
                  </td>
                  <td className="py-2.5 px-4 text-left font-sans text-slate-700 dark:text-slate-300">
                    {topBand[0].replace('.', ',')} MHz ({topBand[1]} QSOs)
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const RateGoalView: React.FC<{
  dataset: ContestDataset;
  older: ContestDataset | null;
  metric: MetricType;
  goalTarget: number;
  onChangeGoal: (next: number) => void;
  scaling: ScalingConfig;
  theme: ThemeColors;
}> = ({ dataset, older, metric, goalTarget, onChangeGoal, scaling, theme }) => {
  const [goalDraft, setGoalDraft] = useState(String(goalTarget));
  const hours = Math.max(1, dataset.hourlyTotal.length);
  const lastHour = dataset.hourlyTotal[dataset.hourlyTotal.length - 1];
  const avgHourly = Math.round(getDatasetTotal(dataset, metric) / hours);
  const projected48h = avgHourly * 48;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Last Hour Rate</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
            {lastHour ? lastHour.qsos : 0} QSO/hr
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Average Pace</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
            {avgHourly.toLocaleString()} {metric}/hr
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">48h Projected Total</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
            {projected48h.toLocaleString()}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            Target {metric} Goal
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              className="w-full px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm"
            />
            <button
              onClick={() => onChangeGoal(Math.max(0, Number(goalDraft) || 0))}
              className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
            >
              Set
            </button>
          </div>
        </div>
      </div>

      <AthenaChart
        windowLabel={`${dataset.meta.label} · Rate & Goal Trajectory`}
        chartTitle={`RATE & GOAL PACE : ${metric}`}
        metric={metric}
        isTotal
        buckets={dataset.hourlyTotal}
        compBuckets={older?.hourlyTotal ?? []}
        compLabel={older?.meta.label ?? ''}
        goalTarget={goalTarget}
        scaling={scaling}
        theme={theme}
        height={340}
      />
    </div>
  );
};

export const LiveStreamView: React.FC<{
  dataset: ContestDataset;
  streamingEnabled: boolean;
  onToggleStream: () => void;
  onInjectQso: (qso?: QsoRecord) => void;
  onInjectUdpXml: (xml: string) => boolean;
}> = ({ dataset, streamingEnabled, onToggleStream, onInjectQso, onInjectUdpXml }) => {
  const [xmlDraft, setXmlDraft] = useState(
    `<contactinfo>\n  <timestamp>${new Date().toISOString().replace('T', ' ').slice(0, 19)}</timestamp>\n  <call>K1LZ</call>\n  <band>14</band>\n  <mode>CW</mode>\n  <rxfreq>140280</rxfreq>\n  <points>3</points>\n  <ismultiplier1>1</ismultiplier1>\n  <operator>DL1ABC</operator>\n</contactinfo>`
  );
  const [xmlFeedback, setXmlFeedback] = useState('');

  const recentQsos = useMemo(() => [...dataset.qsos].slice(-40).reverse(), [dataset.qsos]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Real-Time QSO Stream & N1MM+ UDP Packet Inspector
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulated live contest feed & N1MM+ UDP &lt;contactinfo&gt; XML ingestion · {dataset.qsos.length.toLocaleString()} total QSOs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleStream}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold border transition-colors ${
              streamingEnabled
                ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:border-blue-500'
            }`}
          >
            {streamingEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{streamingEnabled ? 'Streaming Active (Pause)' : 'Start Live Stream'}</span>
          </button>
          <button
            onClick={() => onInjectQso()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Next QSO</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold">UTC Timestamp</th>
                <th className="py-2.5 px-3 text-left font-semibold">Callsign</th>
                <th className="py-2.5 px-3 text-right font-semibold">Band</th>
                <th className="py-2.5 px-3 text-center font-semibold">Mode</th>
                <th className="py-2.5 px-3 text-right font-semibold">Pts</th>
                <th className="py-2.5 px-3 text-right font-semibold">Mult</th>
                <th className="py-2.5 px-3 text-left font-semibold">Operator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
              {recentQsos.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{q.ts}</td>
                  <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">{q.call}</td>
                  <td className="py-2 px-3 text-right">{q.band.replace('.', ',')} MHz</td>
                  <td className="py-2 px-3 text-center">{q.mode}</td>
                  <td className="py-2 px-3 text-right">{q.points}</td>
                  <td className="py-2 px-3 text-right">{q.mults}</td>
                  <td className="py-2 px-3">{q.operator}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Test N1MM+ UDP XML Packet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Matches the PyQt5 UDP Port 12060 &lt;contactinfo&gt; listener parser.
            </p>
          </div>
          <textarea
            value={xmlDraft}
            onChange={(e) => setXmlDraft(e.target.value)}
            rows={10}
            className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] leading-relaxed"
          />
          <button
            onClick={() => {
              const ok = onInjectUdpXml(xmlDraft);
              setXmlFeedback(ok ? 'Packet parsed & appended to charts.' : 'Invalid <contactinfo> XML.');
            }}
            className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Ingest UDP XML Packet
          </button>
          {xmlFeedback && (
            <p className="text-xs text-slate-600 dark:text-slate-300">{xmlFeedback}</p>
          )}
        </div>
      </div>
    </div>
  );
};

export const PyQt5SourceView: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState(PYTHON_FILES[1].name);
  const [copied, setCopied] = useState(false);

  const active = PYTHON_FILES.find((f) => f.name === selectedFile) ?? PYTHON_FILES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(active.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Python + PyQt5 Desktop Application Source
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete runnable PyQt5 suite saved in /python_app · Reads N1MM+ (.s3db), DXLog (.dxn), Win-Test (.adi/.log/.csv) &amp; UDP port 12060
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/athena_n1mm_pyqt5.zip"
            download="athena_n1mm_pyqt5.zip"
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PyQt5 (.zip)</span>
          </a>
          <a
            href="/Athena_Contest_Analytics_Manual.docx"
            download="Athena_Contest_Analytics_Manual.docx"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 text-xs font-semibold whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>User Manual (.docx)</span>
          </a>
          <button
            onClick={() => void downloadPyQt5Bundle()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 text-xs font-semibold whitespace-nowrap"
          >
            <span>Generate Fresh Bundle</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-1">
          {PYTHON_FILES.map((f) => (
            <button
              key={f.name}
              onClick={() => setSelectedFile(f.name)}
              className={`w-full text-left px-3 py-2 rounded text-xs transition-colors ${
                f.name === selectedFile
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="font-mono">{f.name}</div>
              <div
                className={`text-[11px] truncate ${
                  f.name === selectedFile ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {f.summary}
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80">
            <span className="font-mono text-xs font-semibold">{active.name}</span>
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-4 text-[11px] font-mono leading-relaxed overflow-auto max-h-[560px] text-slate-800 dark:text-slate-200 bg-slate-50/50 dark:bg-slate-950/70">
            {active.content}
          </pre>
        </div>
      </div>
    </div>
  );
};
