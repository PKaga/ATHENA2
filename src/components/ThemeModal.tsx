import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ThemeColors } from '../types/contest';
import { THEME_PRESETS } from '../utils/themePresets';

interface ThemeModalProps {
  theme: ThemeColors;
  onApply: (next: ThemeColors) => void;
  onClose: () => void;
}

const COLOR_FIELDS: Array<{ key: keyof Omit<ThemeColors, 'mode' | 'highContrast'>; label: string }> = [
  { key: 'accent', label: 'Primary UI Accent' },
  { key: 'hourlyBar', label: 'Hourly Bar Fill' },
  { key: 'hourlyBarBorder', label: 'Hourly Bar Border' },
  { key: 'accumulatedLine', label: 'Accumulated Curve' },
  { key: 'comparisonLine', label: 'Older Contest Comparison' },
  { key: 'goalLine', label: 'Goal Pace Trajectory' },
];

export const ThemeModal: React.FC<ThemeModalProps> = ({ theme, onApply, onClose }) => {
  const [draft, setDraft] = useState<ThemeColors>({ ...theme });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-lg rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold">Theme & High-Contrast Colors</h2>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close theme customizer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-sm">
          {/* Presets */}
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Quick Presets
            </div>
            <div className="grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => setDraft({ ...preset.colors })}
                  className="px-3 py-2 rounded border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-left flex items-center justify-between bg-slate-50 dark:bg-slate-800/70"
                >
                  <span className="text-xs font-semibold truncate">{preset.name}</span>
                  <span className="flex items-center gap-1 shrink-0 ml-2">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: preset.colors.hourlyBarBorder }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: preset.colors.accumulatedLine }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: preset.colors.comparisonLine }}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Mode & Contrast */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800">
              <button
                onClick={() => setDraft({ ...draft, mode: 'light' })}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  draft.mode === 'light'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Light Mode
              </button>
              <button
                onClick={() => setDraft({ ...draft, mode: 'dark' })}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  draft.mode === 'dark'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Dark Mode
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={draft.highContrast}
                onChange={(e) => setDraft({ ...draft, highContrast: e.target.checked })}
                className="accent-blue-600"
              />
              <span>High-Contrast Chart Borders</span>
            </label>
          </div>

          {/* Color Pickers */}
          <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Custom Chart & Interface Colors
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {COLOR_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 cursor-pointer"
                >
                  <span className="text-xs font-medium">{field.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {draft[field.key]}
                    </span>
                    <input
                      type="color"
                      value={draft[field.key]}
                      onChange={(e) =>
                        setDraft({ ...draft, [field.key]: e.target.value })
                      }
                      className="w-7 h-6 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Apply Colors
          </button>
        </div>
      </div>
    </div>
  );
};
