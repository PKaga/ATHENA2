import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Code2,
  Database,
  Download,
  GitCompare,
  Menu,
  Moon,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import {
  BAND_ORDER,
  BandId,
  ContestDataset,
  LayoutMode,
  LoggerFormat,
  MetricType,
  NavView,
  QsoRecord,
  ScalingConfig,
  ThemeColors,
} from './types/contest';
import {
  buildContestDataset,
  getDatasetTotal,
  parseContestFileBuffer,
  parseN1mmUdpXml,
} from './utils/n1mmParser';
import {
  createInitialSampleDatasets,
  generateSimulatedLiveQso,
} from './utils/sampleContests';
import { DEFAULT_SCALING_LIMITS, THEME_PRESETS } from './utils/themePresets';
import { AthenaChart } from './components/AthenaChart';
import { ScalingModal } from './components/ScalingModal';
import { ThemeModal } from './components/ThemeModal';
import {
  ComparisonView,
  LiveStreamView,
  OperatorView,
  PyQt5SourceView,
  RateGoalView,
} from './components/AnalyticsViews';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'grid', label: 'Band Grid', icon: BarChart3 },
  { id: 'comparison', label: 'Contest Comparison', icon: GitCompare },
  { id: 'operators', label: 'Operator Analytics', icon: Users },
  { id: 'rate', label: 'Rate & Goal Pace', icon: Target },
  { id: 'stream', label: 'Live QSO Stream', icon: Activity },
  { id: 'pyqt5', label: 'PyQt5 Desktop App', icon: Code2 },
];

export default function App() {
  const [datasets, setDatasets] = useState<ContestDataset[]>(() =>
    createInitialSampleDatasets()
  );
  const [loggerFormat, setLoggerFormat] = useState<LoggerFormat>('n1mm');
  const [currentId, setCurrentId] = useState<string>(() => 'cqww2026.s3db::1');
  const [compId, setCompId] = useState<string>(() => 'cqww2025.s3db::1');

  const [activeView, setActiveView] = useState<NavView>('grid');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [metric, setMetric] = useState<MetricType>('QSOs');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('Grid');
  const [selectedBands, setSelectedBands] = useState<BandId[]>([
    '28',
    '14',
    '3.5',
    '21',
    '7',
  ]);
  const [showTotal, setShowTotal] = useState(true);
  const [showOpData, setShowOpData] = useState(false);

  const [refreshMinutes, setRefreshMinutes] = useState<2 | 5>(2);
  const [secondsLeft, setSecondsLeft] = useState<number>(120);
  const [streamingEnabled, setStreamingEnabled] = useState<boolean>(false);

  const [goalTarget, setGoalTarget] = useState<number>(1500);
  const [scaling, setScaling] = useState<ScalingConfig>({
    xMode: 'auto_active',
    manualStart: '2026-11-28T00:00',
    manualEnd: '2026-11-30T00:00',
    yMode: 'auto',
    showPointValues: false,
    manualLimits: { ...DEFAULT_SCALING_LIMITS },
  });

  const [theme, setTheme] = useState<ThemeColors>(() => ({
    ...THEME_PRESETS[1].colors,
  }));

  const [scalingOpen, setScalingOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const primaryInputRef = useRef<HTMLInputElement>(null);
  const compInputRef = useRef<HTMLInputElement>(null);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme.mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme.mode]);

  const loggerDatasets = useMemo(
    () => datasets.filter((d) => d.meta.sourceFormat === loggerFormat),
    [datasets, loggerFormat]
  );

  const currentDataset = useMemo(
    () =>
      loggerDatasets.find((d) => d.meta.id === currentId) ??
      loggerDatasets[0] ??
      datasets[0],
    [loggerDatasets, datasets, currentId]
  );

  const compDataset = useMemo(
    () => (compId ? datasets.find((d) => d.meta.id === compId) ?? null : null),
    [datasets, compId]
  );

  const handleSwitchLogger = (nextFormat: LoggerFormat) => {
    setLoggerFormat(nextFormat);
    const matching = datasets.filter((d) => d.meta.sourceFormat === nextFormat);
    if (matching.length > 0) {
      setCurrentId(matching[0].meta.id);
      if (matching.length > 1) {
        setCompId(matching[1].meta.id);
      } else {
        setCompId('');
      }
    }
  };

  // Countdown timer for 2 min / 5 min Athena refresh cycle
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return refreshMinutes * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [refreshMinutes]);

  const appendQsoToCurrent = (customQso?: QsoRecord) => {
    setDatasets((prev) =>
      prev.map((ds) => {
        if (ds.meta.id !== currentDataset.meta.id) return ds;
        const nextQso = customQso ?? generateSimulatedLiveQso(ds);
        return buildContestDataset([...ds.qsos, nextQso], ds.meta);
      })
    );
  };

  // Real-time QSO streaming interval when toggled on
  useEffect(() => {
    if (!streamingEnabled) return;
    const streamTimer = window.setInterval(() => {
      appendQsoToCurrent();
    }, 2500);
    return () => window.clearInterval(streamTimer);
  }, [streamingEnabled, currentDataset?.meta.id]);

  const handleUploadSqlite = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'primary' | 'comparison'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDbError(null);
    try {
      const buf = await file.arrayBuffer();
      const { format, datasets: parsed } = await parseContestFileBuffer(
        buf,
        file.name,
        target === 'primary' ? loggerFormat : undefined
      );
      if (parsed.length === 0) {
        setDbError(`No contests found in ${file.name}.`);
        return;
      }
      setDatasets((prev) => {
        const filtered = prev.filter(
          (p) => !parsed.some((n) => n.meta.id === p.meta.id)
        );
        return [...parsed, ...filtered];
      });
      if (target === 'primary') {
        setLoggerFormat(format);
        setCurrentId(parsed[0].meta.id);
        if (parsed.length > 1) {
          setCompId(parsed[1].meta.id);
        }
      } else {
        setCompId(parsed[0].meta.id);
      }
    } catch (err) {
      setDbError(
        err instanceof Error
          ? err.message
          : 'Unable to parse N1MM+ (.s3db), DXLog (.dxn), or Win-Test (.adi/.log/.csv) file.'
      );
    }
  };

  const handleToggleBand = (band: BandId) => {
    setSelectedBands((prev) =>
      prev.includes(band) ? prev.filter((b) => b !== band) : [...prev, band]
    );
  };

  const handleToggleDarkLight = () => {
    setTheme((prev) => {
      const nextMode = prev.mode === 'dark' ? 'light' : 'dark';
      return {
        ...prev,
        mode: nextMode,
        hourlyBar: nextMode === 'dark' ? '#1e40af' : '#bae6fd',
        hourlyBarBorder: nextMode === 'dark' ? '#93c5fd' : '#0284c7',
        accumulatedLine: nextMode === 'dark' ? '#f87171' : '#dc2626',
        comparisonLine: nextMode === 'dark' ? '#2dd4bf' : '#0f766e',
      };
    });
  };

  const handleManualUpdateNow = () => {
    setSecondsLeft(refreshMinutes * 60);
    if (streamingEnabled) {
      appendQsoToCurrent();
    }
  };

  const gridColsClass =
    layoutMode === 'Grid'
      ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
      : layoutMode === 'Vertical'
      ? 'grid-cols-1'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4';

  const orderedActiveBands = useMemo(() => {
    // Match Athena screenshot default ordering (28, 14, 3.5, 21, 7, 1.8)
    const preferred: BandId[] = ['28', '14', '3.5', '21', '7', '1.8'];
    return preferred.filter((b) => selectedBands.includes(b));
  }, [selectedBands]);

  const totalSeconds = refreshMinutes * 60;
  const progressPct = Math.max(0, Math.min(100, ((totalSeconds - secondsLeft) / totalSeconds) * 100));

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Hidden SQLite File Inputs */}
      <input
        ref={primaryInputRef}
        type="file"
        accept=".s3db,.dxn,.adi,.adif,.log,.cbr,.csv,.txt,.wt4,.wtb,.db,.sqlite"
        onChange={(e) => handleUploadSqlite(e, 'primary')}
        className="hidden"
      />
      <input
        ref={compInputRef}
        type="file"
        accept=".s3db,.dxn,.adi,.adif,.log,.cbr,.csv,.txt,.wt4,.wtb,.db,.sqlite"
        onChange={(e) => handleUploadSqlite(e, 'comparison')}
        className="hidden"
      />

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-60 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/app_icon.png"
              alt="Athena Contest Analytics icon"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap truncate">
                Athena Contest
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                N1MM+, DXLog &amp; Win-Test
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveView(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                style={active ? { backgroundColor: theme.accent } : undefined}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <a
            href="/athena_n1mm_pyqt5.zip"
            download="athena_n1mm_pyqt5.zip"
            className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: theme.accent }}
          >
            <span className="flex items-center gap-2">
              <Download className="w-3.5 h-3.5" />
              <span>Download PyQt5 (.zip)</span>
            </span>
            <span className="font-mono text-[10px] opacity-85">ZIP</span>
          </a>

          <a
            href="/Athena_Contest_Analytics_Manual.docx"
            download="Athena_Contest_Analytics_Manual.docx"
            className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 transition-colors"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-3.5 h-3.5" />
              <span>User Manual (.docx)</span>
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">WORD</span>
          </a>

          <button
            onClick={() => setStreamingEnabled((s) => !s)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold border transition-colors ${
              streamingEnabled
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-500'
            }`}
          >
            <span className="flex items-center gap-2">
              <Activity className="w-3.5 h-3.5" />
              <span>Live Stream</span>
            </span>
            <span className="font-mono text-[11px]">
              {streamingEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            onClick={handleToggleDarkLight}
            className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 transition-colors"
          >
            <span className="flex items-center gap-2">
              {theme.mode === 'dark' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              <span>{theme.mode === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {theme.mode === 'dark' ? 'Dark' : 'Light'}
            </span>
          </button>

          <button
            onClick={() => setThemeOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 transition-colors"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Customize Theme Colors</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb / Database Source + Primary Actions */}
        <header className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 dark:border-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                <span className="font-mono truncate">{currentDataset.meta.sourceName}</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {currentDataset.meta.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => primaryInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {loggerFormat === 'dxlog'
                  ? 'Open .dxn'
                  : loggerFormat === 'wintest'
                  ? 'Open Win-Test'
                  : 'Open .s3db'}
              </span>
            </button>
            <a
              href="/athena_n1mm_pyqt5.zip"
              download="athena_n1mm_pyqt5.zip"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-white whitespace-nowrap hover:opacity-90"
              style={{ backgroundColor: theme.accent }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PyQt5 (.zip)</span>
            </a>
          </div>
        </header>

        {/* Athena Workspace Control Strip */}
        <div className="px-4 py-2.5 bg-slate-100/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
          {/* Switchable Database Program Toggle: N1MM+ vs DXLog vs Win-Test */}
          <div
            role="group"
            aria-label="Database program source"
            className="inline-flex items-center p-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <button
              onClick={() => handleSwitchLogger('n1mm')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                loggerFormat === 'n1mm'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={loggerFormat === 'n1mm' ? { backgroundColor: theme.accent } : undefined}
            >
              N1MM+ (.s3db)
            </button>
            <button
              onClick={() => handleSwitchLogger('dxlog')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                loggerFormat === 'dxlog'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={loggerFormat === 'dxlog' ? { backgroundColor: theme.accent } : undefined}
            >
              DXLog (.dxn)
            </button>
            <button
              onClick={() => handleSwitchLogger('wintest')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                loggerFormat === 'wintest'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={loggerFormat === 'wintest' ? { backgroundColor: theme.accent } : undefined}
            >
              Win-Test (.adi/.log)
            </button>
          </div>

          {/* Contest Dropdown */}
          <select
            aria-label="Select current contest"
            value={currentDataset.meta.id}
            onChange={(e) => setCurrentId(e.target.value)}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold max-w-[220px]"
          >
            {loggerDatasets.map((d) => (
              <option key={d.meta.id} value={d.meta.id}>
                {d.meta.label}
              </option>
            ))}
          </select>

          <span className="text-slate-500 dark:text-slate-400 font-medium">vs</span>

          {/* Comparison Contest Dropdown */}
          <select
            aria-label="Select older contest for comparison"
            value={compId}
            onChange={(e) => setCompId(e.target.value)}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium max-w-[220px]"
          >
            <option value="">No comparison contest</option>
            {datasets.map((d) => (
              <option key={d.meta.id} value={d.meta.id}>
                {d.meta.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => compInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500 font-medium whitespace-nowrap"
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>Older DB</span>
          </button>

          {/* 2 min / 5 min Update Interval */}
          <select
            aria-label="Update interval"
            value={refreshMinutes}
            onChange={(e) => {
              const mins = Number(e.target.value) as 2 | 5;
              setRefreshMinutes(mins);
              setSecondsLeft(mins * 60);
            }}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
          >
            <option value={2}>2 min</option>
            <option value={5}>5 min</option>
          </select>

          {/* Op data checkbox */}
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={showOpData}
              onChange={(e) => {
                setShowOpData(e.target.checked);
                if (e.target.checked) setActiveView('operators');
                else if (activeView === 'operators') setActiveView('grid');
              }}
              className="accent-blue-600"
            />
            <span>Op data</span>
          </label>

          {/* Metric Selector */}
          <select
            aria-label="Metric type"
            value={metric}
            onChange={(e) => setMetric(e.target.value as MetricType)}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
          >
            <option value="QSOs">QSO&apos;s</option>
            <option value="Points">Points</option>
            <option value="Multipliers">Multipliers</option>
            <option value="Score">Score</option>
          </select>

          {/* Layout Mode */}
          <select
            aria-label="Chart layout"
            value={layoutMode}
            onChange={(e) => setLayoutMode(e.target.value as LayoutMode)}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="Grid">Grid (3x2)</option>
            <option value="Vertical">Vertical</option>
            <option value="Horizontal">Compact 4-Col</option>
          </select>

          <button
            onClick={() => setScalingOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500 font-medium whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Scaling</span>
          </button>

          <button
            onClick={() => setActiveView('rate')}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500 font-medium whitespace-nowrap"
          >
            Goal
          </button>

          <button
            onClick={() => setStatsOpen((s) => !s)}
            className={`px-2.5 py-1.5 rounded border font-medium whitespace-nowrap ${
              statsOpen
                ? 'text-white border-transparent'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500'
            }`}
            style={statsOpen ? { backgroundColor: theme.accent } : undefined}
          >
            Stats
          </button>

          <div className="h-5 w-px bg-slate-300 dark:bg-slate-700 mx-0.5 hidden sm:block" />

          {/* Band Filter Toggles */}
          <button
            onClick={() => {
              setSelectedBands([...BAND_ORDER]);
              setShowTotal(true);
            }}
            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500 font-medium whitespace-nowrap"
          >
            All Bands
          </button>

          <button
            onClick={() => setShowTotal((t) => !t)}
            className={`px-2.5 py-1.5 rounded border font-semibold whitespace-nowrap ${
              showTotal
                ? 'text-white border-transparent'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800'
            }`}
            style={showTotal ? { backgroundColor: theme.accent } : undefined}
          >
            Total
          </button>

          {BAND_ORDER.map((b) => {
            const active = selectedBands.includes(b);
            return (
              <button
                key={b}
                onClick={() => handleToggleBand(b)}
                className={`px-2.5 py-1.5 rounded border font-mono font-semibold whitespace-nowrap ${
                  active
                    ? 'text-white border-transparent'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
                style={active ? { backgroundColor: theme.accent } : undefined}
              >
                {b.replace('.', ',')}
              </button>
            );
          })}
        </div>

        {/* Optional Quick Stats Summary Strip */}
        {statsOpen && (
          <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
            <span>
              QSOs: <strong>{getDatasetTotal(currentDataset, 'QSOs').toLocaleString()}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Points: <strong>{getDatasetTotal(currentDataset, 'Points').toLocaleString()}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Multipliers: <strong>{getDatasetTotal(currentDataset, 'Multipliers').toLocaleString()}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Score: <strong>{getDatasetTotal(currentDataset, 'Score').toLocaleString()}</strong>
            </span>
            {compDataset && (
              <>
                <span aria-hidden="true">·</span>
                <span style={{ color: theme.comparisonLine }}>
                  {compDataset.meta.label}:{' '}
                  <strong>{getDatasetTotal(compDataset, metric).toLocaleString()} {metric}</strong>
                </span>
              </>
            )}
          </div>
        )}

        {dbError && (
          <div className="mx-4 mt-3 px-4 py-2.5 rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 text-xs text-red-800 dark:text-red-200 flex items-center justify-between">
            <span>{dbError}</span>
            <button onClick={() => setDbError(null)} className="font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Active Analytics Viewport */}
        <main className="flex-1 p-4 overflow-y-auto">
          {activeView === 'grid' && (
            <div className={`grid gap-3.5 ${gridColsClass}`}>
              {orderedActiveBands.map((band) => (
                <AthenaChart
                  key={band}
                  windowLabel={`${currentDataset.meta.label}, Band: ${band.replace('.', ',')}`}
                  chartTitle={`${currentDataset.meta.label}   ${band.replace('.', ',')} MHz : ${metric}`}
                  metric={metric}
                  isTotal={false}
                  buckets={currentDataset.hourlyByBand[band]}
                  compBuckets={compDataset?.hourlyByBand[band] ?? []}
                  compLabel={compDataset?.meta.label ?? ''}
                  scaling={scaling}
                  theme={theme}
                />
              ))}
              {showTotal && (
                <AthenaChart
                  windowLabel={`${currentDataset.meta.label}, Total of all bands`}
                  chartTitle={`${currentDataset.meta.label}   ALL BANDS TOTAL`}
                  metric={metric}
                  isTotal
                  buckets={currentDataset.hourlyTotal}
                  compBuckets={compDataset?.hourlyTotal ?? []}
                  compLabel={compDataset?.meta.label ?? ''}
                  goalTarget={goalTarget}
                  scaling={scaling}
                  theme={theme}
                />
              )}
            </div>
          )}

          {activeView === 'comparison' && (
            <ComparisonView
              current={currentDataset}
              older={compDataset}
              metric={metric}
              goalTarget={goalTarget}
              scaling={scaling}
              theme={theme}
            />
          )}

          {activeView === 'operators' && <OperatorView dataset={currentDataset} />}

          {activeView === 'rate' && (
            <RateGoalView
              dataset={currentDataset}
              older={compDataset}
              metric={metric}
              goalTarget={goalTarget}
              onChangeGoal={setGoalTarget}
              scaling={scaling}
              theme={theme}
            />
          )}

          {activeView === 'stream' && (
            <LiveStreamView
              dataset={currentDataset}
              streamingEnabled={streamingEnabled}
              onToggleStream={() => setStreamingEnabled((s) => !s)}
              onInjectQso={(q) => appendQsoToCurrent(q)}
              onInjectUdpXml={(xml) => {
                const parsed = parseN1mmUdpXml(xml);
                if (!parsed) return false;
                appendQsoToCurrent(parsed);
                return true;
              }}
            />
          )}

          {activeView === 'pyqt5' && <PyQt5SourceView />}
        </main>

        {/* Athena Bottom Countdown & Refresh Bar */}
        <footer className="px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-slate-600 dark:text-slate-400 font-medium whitespace-nowrap">
              Next update:
            </span>
            <div className="w-40 h-3.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden border border-slate-300 dark:border-slate-700">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: theme.accent,
                }}
              />
            </div>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 w-12">
              {secondsLeft}s
            </span>
            <button
              onClick={handleManualUpdateNow}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 font-semibold whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Update now!</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>{currentDataset.qsos.length.toLocaleString()} QSOs</span>
            <span aria-hidden="true">·</span>
            <span>{refreshMinutes} min poll</span>
            {compDataset && (
              <>
                <span aria-hidden="true">·</span>
                <span>Comparing {compDataset.meta.label}</span>
              </>
            )}
          </div>
        </footer>
      </div>

      {/* Modals */}
      {scalingOpen && (
        <ScalingModal
          scaling={scaling}
          onSave={setScaling}
          onClose={() => setScalingOpen(false)}
        />
      )}
      {themeOpen && (
        <ThemeModal
          theme={theme}
          onApply={setTheme}
          onClose={() => setThemeOpen(false)}
        />
      )}
    </div>
  );
}
