import React, { useMemo, useState } from 'react';
import {
  HourlyBucket,
  MetricType,
  ScalingConfig,
  ThemeColors,
} from '../types/contest';
import { getBucketAccValue, getBucketHourlyValue } from '../utils/n1mmParser';

interface AthenaChartProps {
  windowLabel: string;
  chartTitle: string;
  metric: MetricType;
  isTotal: boolean;
  buckets: HourlyBucket[];
  compBuckets?: HourlyBucket[];
  compLabel?: string;
  goalTarget?: number;
  scaling: ScalingConfig;
  theme: ThemeColors;
  height?: number;
}

function niceCeil(val: number): number {
  if (val <= 0) return 10;
  const exp = Math.floor(Math.log10(val));
  const base = 10 ** exp;
  const frac = val / base;
  let nice = 10;
  if (frac <= 1.2) nice = 1.2;
  else if (frac <= 1.5) nice = 1.5;
  else if (frac <= 2) nice = 2;
  else if (frac <= 2.5) nice = 2.5;
  else if (frac <= 3) nice = 3;
  else if (frac <= 5) nice = 5;
  else if (frac <= 8) nice = 8;
  return Math.ceil(nice * base);
}

export const AthenaChart: React.FC<AthenaChartProps> = ({
  windowLabel,
  chartTitle,
  metric,
  isTotal,
  buckets,
  compBuckets = [],
  compLabel = '',
  goalTarget = 0,
  scaling,
  theme,
  height = 290,
}) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const visibleBuckets = useMemo(() => {
    if (scaling.xMode === 'manual' && scaling.manualStart && scaling.manualEnd) {
      const sMs = Date.parse(`${scaling.manualStart}Z`);
      const eMs = Date.parse(`${scaling.manualEnd}Z`);
      if (!Number.isNaN(sMs) && !Number.isNaN(eMs)) {
        return buckets.filter((b) => b.hourMs >= sMs && b.hourMs <= eMs);
      }
    }
    return buckets;
  }, [buckets, scaling.xMode, scaling.manualStart, scaling.manualEnd]);

  const { maxHourly, maxAcc } = useMemo(() => {
    const scope = isTotal ? 'total' : 'band';
    if (scaling.yMode === 'manual') {
      return {
        maxHourly: Math.max(1, scaling.manualLimits[`${scope}_hourly_${metric}`] ?? 100),
        maxAcc: Math.max(1, scaling.manualLimits[`${scope}_acc_${metric}`] ?? 1000),
      };
    }
    const rawH = visibleBuckets.reduce(
      (acc, b) => Math.max(acc, getBucketHourlyValue(b, metric)),
      5
    );
    let rawA = visibleBuckets.reduce(
      (acc, b) => Math.max(acc, getBucketAccValue(b, metric)),
      10
    );
    if (compBuckets.length > 0) {
      const compMax = compBuckets.reduce(
        (acc, b) => Math.max(acc, getBucketAccValue(b, metric)),
        0
      );
      rawA = Math.max(rawA, compMax);
    }
    if (isTotal && goalTarget > 0) {
      rawA = Math.max(rawA, goalTarget);
    }
    return {
      maxHourly: niceCeil(rawH * 1.1),
      maxAcc: niceCeil(rawA * 1.08),
    };
  }, [visibleBuckets, compBuckets, isTotal, goalTarget, metric, scaling]);

  const svgW = 640;
  const svgH = height;
  const padL = 62;
  const padR = 64;
  const padT = 32;
  const padB = 54;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const n = visibleBuckets.length;
  const slotW = n > 0 ? plotW / n : plotW;
  const barW = Math.max(2, slotW * 0.68);

  const yLeftTicks = [0, 0.25, 0.5, 0.75, 1];
  const isDark = theme.mode === 'dark';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const axisLabelColor = isDark ? '#cbd5e1' : '#334155';
  const leftAxisColor = isDark ? '#60a5fa' : '#1d4ed8';
  const rightAxisColor = theme.accumulatedLine;

  const accPoints = useMemo(() => {
    return visibleBuckets.map((b, i) => {
      const val = getBucketAccValue(b, metric);
      const x = padL + (i + 0.5) * slotW;
      const y = padT + plotH - Math.min(1, val / maxAcc) * plotH;
      return { x, y, val, b };
    });
  }, [visibleBuckets, metric, maxAcc, padL, padT, plotH, slotW]);

  const compPoints = useMemo(() => {
    if (!compBuckets.length || n === 0) return [];
    const limit = Math.min(n, compBuckets.length);
    return Array.from({ length: limit }, (_, i) => {
      const val = getBucketAccValue(compBuckets[i], metric);
      const x = padL + (i + 0.5) * slotW;
      const y = padT + plotH - Math.min(1, val / maxAcc) * plotH;
      return { x, y, val, b: compBuckets[i] };
    });
  }, [compBuckets, n, metric, maxAcc, padL, padT, plotH, slotW]);

  const accPolyline = accPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const compPolyline = compPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const hovered = hoverIndex !== null ? visibleBuckets[hoverIndex] : null;
  const hoveredComp =
    hoverIndex !== null && hoverIndex < compBuckets.length ? compBuckets[hoverIndex] : null;

  return (
    <div
      className={`rounded-lg border transition-colors ${
        theme.highContrast
          ? 'border-slate-300 dark:border-slate-700'
          : 'border-slate-200 dark:border-slate-800'
      } bg-white dark:bg-slate-900 flex flex-col overflow-hidden`}
    >
      {/* Window Caption Header (Athena Sub-window strip) */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
          {windowLabel}
        </span>
        <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0 ml-2">
          {visibleBuckets.length}h
        </span>
      </div>

      {/* Chart Title & Legend */}
      <div className="px-3 pt-2.5 pb-1 flex flex-col items-center gap-1">
        <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50 text-center">
          {chartTitle}
        </h3>
        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-3.5 h-2.5 border"
              style={{
                backgroundColor: theme.hourlyBar,
                borderColor: theme.hourlyBarBorder,
              }}
            />
            <span>{metric}/hr</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-4 h-0.5"
              style={{ backgroundColor: theme.accumulatedLine }}
            />
            <span>Accumulated</span>
          </span>
          {compBuckets.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-4 border-t-2 border-dashed"
                style={{ borderColor: theme.comparisonLine }}
              />
              <span className="truncate max-w-[140px]">{compLabel}</span>
            </span>
          )}
          {isTotal && goalTarget > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-4 border-t-2 border-dotted"
                style={{ borderColor: theme.goalLine }}
              />
              <span>Goal ({goalTarget.toLocaleString()})</span>
            </span>
          )}
        </div>
      </div>

      {/* Main SVG Plot */}
      <div className="relative px-1 pb-2">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto select-none block"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => {
            if (n === 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * svgW;
            if (relX < padL || relX > svgW - padR) {
              setHoverIndex(null);
              return;
            }
            const idx = Math.max(0, Math.min(n - 1, Math.floor((relX - padL) / slotW)));
            setHoverIndex(idx);
          }}
        >
          {/* Horizontal gridlines + Y ticks */}
          {yLeftTicks.map((frac) => {
            const y = padT + plotH - frac * plotH;
            const leftVal = Math.round(maxHourly * frac);
            const rightVal = Math.round(maxAcc * frac);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke={gridStroke}
                  strokeDasharray="2,2"
                  strokeWidth={1}
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill={leftAxisColor}
                  fontSize="10"
                  className="font-mono tabular-nums"
                >
                  {leftVal.toLocaleString()}
                </text>
                <text
                  x={svgW - padR + 6}
                  y={y + 3}
                  textAnchor="start"
                  fill={rightAxisColor}
                  fontSize="10"
                  className="font-mono tabular-nums"
                >
                  {rightVal.toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* Plot Border */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke={isDark ? '#334155' : '#94a3b8'}
            strokeWidth={1}
          />

          {/* Left Y-Axis Title */}
          <text
            x={14}
            y={padT + plotH / 2}
            fill={leftAxisColor}
            fontSize="10"
            fontWeight="600"
            textAnchor="middle"
            transform={`rotate(-90 14 ${padT + plotH / 2})`}
          >
            {metric} per hour
          </text>

          {/* Right Y-Axis Title */}
          <text
            x={svgW - 11}
            y={padT + plotH / 2}
            fill={rightAxisColor}
            fontSize="10"
            fontWeight="600"
            textAnchor="middle"
            transform={`rotate(-90 ${svgW - 11} ${padT + plotH / 2})`}
          >
            Total {metric}
          </text>

          {/* Hourly Bars */}
          {visibleBuckets.map((b, i) => {
            const val = getBucketHourlyValue(b, metric);
            const barH = Math.min(plotH, (val / maxHourly) * plotH);
            const bx = padL + i * slotW + (slotW - barW) / 2;
            const by = padT + plotH - barH;
            const isHovered = hoverIndex === i;
            return (
              <g key={b.hourIndex}>
                <rect
                  x={bx}
                  y={by}
                  width={barW}
                  height={Math.max(0, barH)}
                  fill={theme.hourlyBar}
                  stroke={isHovered ? theme.accent : theme.hourlyBarBorder}
                  strokeWidth={isHovered ? 1.5 : 0.9}
                  opacity={isHovered ? 1 : 0.92}
                />
                {scaling.showPointValues && val > 0 && slotW >= 12 && (
                  <text
                    x={bx + barW / 2}
                    y={Math.max(padT + 9, by - 3)}
                    textAnchor="middle"
                    fill={axisLabelColor}
                    fontSize="8.5"
                    className="font-mono tabular-nums"
                  >
                    {val}
                  </text>
                )}
              </g>
            );
          })}

          {/* Goal Pace Line */}
          {isTotal && goalTarget > 0 && (
            <line
              x1={padL}
              y1={padT + plotH}
              x2={svgW - padR}
              y2={Math.max(padT, padT + plotH - (goalTarget / maxAcc) * plotH)}
              stroke={theme.goalLine}
              strokeWidth={1.75}
              strokeDasharray="4,4"
            />
          )}

          {/* Older Contest Comparison Polyline */}
          {compPoints.length > 1 && (
            <polyline
              fill="none"
              stroke={theme.comparisonLine}
              strokeWidth={2}
              strokeDasharray="5,4"
              points={compPolyline}
            />
          )}

          {/* Current Contest Accumulated Polyline */}
          {accPoints.length > 1 && (
            <polyline
              fill="none"
              stroke={theme.accumulatedLine}
              strokeWidth={2.2}
              points={accPolyline}
            />
          )}

          {/* Diamond Markers */}
          {accPoints.map((pt, i) => {
            const step = n > 28 ? 2 : 1;
            if (i % step !== 0 && i !== n - 1 && i !== hoverIndex) return null;
            const r = i === hoverIndex ? 4.2 : 3;
            return (
              <polygon
                key={i}
                points={`${pt.x},${pt.y - r} ${pt.x + r},${pt.y} ${pt.x},${pt.y + r} ${pt.x - r},${pt.y}`}
                fill={isDark ? '#0f172a' : '#ffffff'}
                stroke={theme.accumulatedLine}
                strokeWidth={1.5}
              />
            );
          })}

          {/* Hover Crosshair */}
          {hoverIndex !== null && accPoints[hoverIndex] && (
            <line
              x1={accPoints[hoverIndex].x}
              y1={padT}
              x2={accPoints[hoverIndex].x}
              y2={padT + plotH}
              stroke={theme.accent}
              strokeWidth={1}
              strokeDasharray="3,3"
            />
          )}

          {/* X-Axis Timestamps */}
          {visibleBuckets.map((b, i) => {
            const step = Math.max(1, Math.floor(n / 9));
            if (i % step !== 0 && i !== n - 1) return null;
            const tx = padL + (i + 0.5) * slotW;
            return (
              <g key={b.hourIndex}>
                <line
                  x1={tx}
                  y1={padT + plotH}
                  x2={tx}
                  y2={padT + plotH + 4}
                  stroke={isDark ? '#475569' : '#64748b'}
                />
                <text
                  x={tx}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  fill={axisLabelColor}
                  fontSize="9"
                  className="font-mono tabular-nums"
                >
                  {b.hourLabel.slice(0, 6)} {b.hourLabel.slice(7)}
                </text>
              </g>
            );
          })}

          <text
            x={padL + plotW / 2}
            y={svgH - 6}
            textAnchor="middle"
            fill={axisLabelColor}
            fontSize="10"
            fontWeight="600"
          >
            UTC Contest Time
          </text>
        </svg>

        {/* Interactive Hover Readout */}
        {hovered && (
          <div className="mx-2 mt-1 px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {hovered.hourLabel} UTC
            </span>
            <div className="flex items-center gap-3 text-slate-700 dark:text-slate-200">
              <span>
                Hourly: <strong>{getBucketHourlyValue(hovered, metric).toLocaleString()}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Acc: <strong>{getBucketAccValue(hovered, metric).toLocaleString()}</strong>
              </span>
              {hoveredComp && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: theme.comparisonLine }}>
                    Older: <strong>{getBucketAccValue(hoveredComp, metric).toLocaleString()}</strong>
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
