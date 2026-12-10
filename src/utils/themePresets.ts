import { ThemeColors } from '../types/contest';

export interface ThemePreset {
  id: string;
  name: string;
  colors: ThemeColors;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'athena-light',
    name: 'Athena Classic Light',
    colors: {
      mode: 'light',
      accent: '#2563eb',
      hourlyBar: '#bae6fd',
      hourlyBarBorder: '#0284c7',
      accumulatedLine: '#dc2626',
      comparisonLine: '#0f766e',
      goalLine: '#d97706',
      highContrast: true,
    },
  },
  {
    id: 'night-contrast',
    name: 'High-Contrast Night',
    colors: {
      mode: 'dark',
      accent: '#3b82f6',
      hourlyBar: '#1e40af',
      hourlyBarBorder: '#93c5fd',
      accumulatedLine: '#f87171',
      comparisonLine: '#2dd4bf',
      goalLine: '#fbbf24',
      highContrast: true,
    },
  },
  {
    id: 'amber-dx',
    name: 'Amber DX Scope',
    colors: {
      mode: 'dark',
      accent: '#f59e0b',
      hourlyBar: '#78350f',
      hourlyBarBorder: '#fbbf24',
      accumulatedLine: '#38bdf8',
      comparisonLine: '#a3e635',
      goalLine: '#f43f5e',
      highContrast: true,
    },
  },
  {
    id: 'paper-print',
    name: 'Crisp Paper Print',
    colors: {
      mode: 'light',
      accent: '#0f172a',
      hourlyBar: '#cbd5e1',
      hourlyBarBorder: '#334155',
      accumulatedLine: '#b91c1c',
      comparisonLine: '#0369a1',
      goalLine: '#b45309',
      highContrast: true,
    },
  },
];

export const DEFAULT_SCALING_LIMITS: Record<string, number> = {
  band_hourly_Score: 10000,
  band_hourly_QSOs: 200,
  band_hourly_Multipliers: 20,
  band_hourly_Points: 500,
  total_hourly_Score: 500000,
  total_hourly_QSOs: 200,
  total_hourly_Multipliers: 100,
  total_hourly_Points: 1000,
  band_acc_Score: 50000,
  band_acc_QSOs: 2000,
  band_acc_Multipliers: 200,
  band_acc_Points: 7000,
  total_acc_Score: 5000000,
  total_acc_QSOs: 5000,
  total_acc_Multipliers: 1000,
  total_acc_Points: 5000,
};
