export type BandId = '1.8' | '3.5' | '7' | '14' | '21' | '28';

export const BAND_ORDER: BandId[] = ['1.8', '3.5', '7', '14', '21', '28'];

export type MetricType = 'QSOs' | 'Points' | 'Multipliers' | 'Score';

export type LayoutMode = 'Grid' | 'Vertical' | 'Horizontal';

export type NavView =
  | 'grid'
  | 'comparison'
  | 'operators'
  | 'rate'
  | 'stream'
  | 'pyqt5';

export type LoggerFormat = 'n1mm' | 'dxlog' | 'wintest';

export interface ContestMeta {
  id: string;
  contestNr: number;
  contestName: string;
  startDate: string;
  sourceName: string;
  sourceFormat: LoggerFormat;
  label: string;
}

export interface QsoRecord {
  id: string;
  ts: string; // ISO UTC or YYYY-MM-DD HH:MM:SS
  timestampMs: number;
  band: BandId;
  call: string;
  mode: string;
  freq: number;
  points: number;
  mults: number;
  operator: string;
  country: string;
  isRun: boolean;
}

export interface HourlyBucket {
  hourIndex: number;
  hourMs: number;
  hourLabel: string;
  qsos: number;
  points: number;
  mults: number;
  score: number;
  accQsos: number;
  accPoints: number;
  accMults: number;
  accScore: number;
}

export interface ContestDataset {
  meta: ContestMeta;
  qsos: QsoRecord[];
  startMs: number;
  endMs: number;
  bands: BandId[];
  hourlyByBand: Record<BandId, HourlyBucket[]>;
  hourlyTotal: HourlyBucket[];
}

export type XScaleMode =
  | 'auto_active'
  | 'auto_all'
  | 'round_active'
  | 'round_all'
  | 'manual';

export interface ScalingConfig {
  xMode: XScaleMode;
  manualStart: string;
  manualEnd: string;
  yMode: 'auto' | 'manual';
  showPointValues: boolean;
  manualLimits: Record<string, number>;
}

export interface ThemeColors {
  mode: 'dark' | 'light';
  accent: string;
  hourlyBar: string;
  hourlyBarBorder: string;
  accumulatedLine: string;
  comparisonLine: string;
  goalLine: string;
  highContrast: boolean;
}
