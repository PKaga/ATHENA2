import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ScalingConfig, XScaleMode } from '../types/contest';

interface ScalingModalProps {
  scaling: ScalingConfig;
  onSave: (next: ScalingConfig) => void;
  onClose: () => void;
}

const X_OPTIONS: Array<{ value: XScaleMode; label: string }> = [
  { value: 'auto_active', label: 'Auto time scale, based on active band' },
  { value: 'auto_all', label: 'Auto time scale, based on all bands (widest)' },
  { value: 'round_active', label: 'Rounded to nearest full day, based on active band' },
  { value: 'round_all', label: 'Rounded to nearest full day, based on all bands (widest)' },
  { value: 'manual', label: 'Manual, fixed time period' },
];

const LIMIT_GROUPS = [
  {
    title: 'Hourly (Band)',
    keys: [
      { key: 'band_hourly_Score', label: 'Band score views' },
      { key: 'band_hourly_QSOs', label: 'Band QSO views' },
      { key: 'band_hourly_Multipliers', label: 'Band mult views' },
      { key: 'band_hourly_Points', label: 'Band point views' },
    ],
  },
  {
    title: 'Hourly (Total)',
    keys: [
      { key: 'total_hourly_Score', label: 'Total score view' },
      { key: 'total_hourly_QSOs', label: 'Total QSO view' },
      { key: 'total_hourly_Multipliers', label: 'Total mult view' },
      { key: 'total_hourly_Points', label: 'Total point view' },
    ],
  },
  {
    title: 'Accumulated (Band)',
    keys: [
      { key: 'band_acc_Score', label: 'Band score views' },
      { key: 'band_acc_QSOs', label: 'Band QSO views' },
      { key: 'band_acc_Multipliers', label: 'Band mult views' },
      { key: 'band_acc_Points', label: 'Band point views' },
    ],
  },
  {
    title: 'Accumulated (Total)',
    keys: [
      { key: 'total_acc_Score', label: 'Total score view' },
      { key: 'total_acc_QSOs', label: 'Total QSO view' },
      { key: 'total_acc_Multipliers', label: 'Total mult view' },
      { key: 'total_acc_Points', label: 'Total point view' },
    ],
  },
];

export const ScalingModal: React.FC<ScalingModalProps> = ({
  scaling,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ScalingConfig>({
    ...scaling,
    manualLimits: { ...scaling.manualLimits },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-2xl rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold">Define Window Scaling</h2>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close scaling dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto text-sm">
          {/* X-axis section */}
          <fieldset className="space-y-2.5">
            <legend className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              X-axis setting (date / UTC)
            </legend>
            <div className="space-y-1.5">
              {X_OPTIONS.map((opt) => (
                <label key={opt.value} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="xMode"
                    checked={draft.xMode === opt.value}
                    onChange={() => setDraft({ ...draft, xMode: opt.value })}
                    className="accent-blue-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 pl-6">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Start date / time (UTC)
                </label>
                <input
                  type="datetime-local"
                  value={draft.manualStart}
                  disabled={draft.xMode !== 'manual'}
                  onChange={(e) => setDraft({ ...draft, manualStart: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  End date / time (UTC)
                </label>
                <input
                  type="datetime-local"
                  value={draft.manualEnd}
                  disabled={draft.xMode !== 'manual'}
                  onChange={(e) => setDraft({ ...draft, manualEnd: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs disabled:opacity-50"
                />
              </div>
            </div>
          </fieldset>

          {/* Y-axis section */}
          <fieldset className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <legend className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Y-axis setting (Score / QSO / Mult / Points)
            </legend>
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="yMode"
                  checked={draft.yMode === 'auto'}
                  onChange={() => setDraft({ ...draft, yMode: 'auto' })}
                  className="accent-blue-600"
                />
                <span>Auto</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="yMode"
                  checked={draft.yMode === 'manual'}
                  onChange={() => setDraft({ ...draft, yMode: 'manual' })}
                  className="accent-blue-600"
                />
                <span>Manual, fixed max value</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {LIMIT_GROUPS.map((grp) => (
                <div
                  key={grp.title}
                  className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2"
                >
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {grp.title}
                  </div>
                  {grp.keys.map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-400">{item.label}</span>
                      <input
                        type="number"
                        min={1}
                        disabled={draft.yMode !== 'manual'}
                        value={draft.manualLimits[item.key] ?? 100}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            manualLimits: {
                              ...draft.manualLimits,
                              [item.key]: Math.max(1, Number(e.target.value) || 1),
                            },
                          })
                        }
                        className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-right disabled:opacity-50"
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2.5 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showPointValues}
                onChange={(e) => setDraft({ ...draft, showPointValues: e.target.checked })}
                className="accent-blue-600"
              />
              <span>Show point values above hourly bars</span>
            </label>
          </fieldset>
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
              onSave(draft);
              onClose();
            }}
            className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Apply Scaling
          </button>
        </div>
      </div>
    </div>
  );
};
