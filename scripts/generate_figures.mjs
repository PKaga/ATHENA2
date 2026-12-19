import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const OUT_DIR = path.resolve('manual_assets');
fs.mkdirSync(OUT_DIR, { recursive: true });

const FONT_SANS = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_SANS_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Medium.ttf';
const FONT_MONO_BOLD = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf';

function esc(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

class MvgCanvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.bg = bg;
    this.cmds = [];
  }

  rect(x, y, w, h, { fill = 'none', stroke = 'none', sw = 1, rx = 0 } = {}) {
    this.cmds.push(`fill "${fill}"`);
    this.cmds.push(`stroke "${stroke}"`);
    this.cmds.push(`stroke-width ${stroke === 'none' ? 0 : sw}`);
    this.cmds.push(`stroke-dasharray none`);
    if (rx > 0) {
      this.cmds.push(`roundrectangle ${x},${y} ${x + w},${y + h} ${rx},${rx}`);
    } else {
      this.cmds.push(`rectangle ${x},${y} ${x + w},${y + h}`);
    }
  }

  circle(cx, cy, r, { fill = 'none', stroke = 'none', sw = 1 } = {}) {
    this.cmds.push(`fill "${fill}"`);
    this.cmds.push(`stroke "${stroke}"`);
    this.cmds.push(`stroke-width ${stroke === 'none' ? 0 : sw}`);
    this.cmds.push(`stroke-dasharray none`);
    this.cmds.push(`circle ${cx},${cy} ${cx + r},${cy}`);
  }

  line(x1, y1, x2, y2, { stroke = '#000', sw = 1, dash = null } = {}) {
    this.cmds.push(`fill none`);
    this.cmds.push(`stroke "${stroke}"`);
    this.cmds.push(`stroke-width ${sw}`);
    this.cmds.push(`stroke-dasharray ${dash ? dash : 'none'}`);
    this.cmds.push(`line ${x1},${y1} ${x2},${y2}`);
  }

  polyline(pts, { stroke = '#000', sw = 2, dash = null } = {}) {
    if (pts.length < 2) return;
    this.cmds.push(`fill none`);
    this.cmds.push(`stroke "${stroke}"`);
    this.cmds.push(`stroke-width ${sw}`);
    this.cmds.push(`stroke-dasharray ${dash ? dash : 'none'}`);
    const pStr = pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    this.cmds.push(`polyline ${pStr}`);
  }

  polygon(pts, { fill = 'none', stroke = 'none', sw = 1 } = {}) {
    this.cmds.push(`fill "${fill}"`);
    this.cmds.push(`stroke "${stroke}"`);
    this.cmds.push(`stroke-width ${stroke === 'none' ? 0 : sw}`);
    this.cmds.push(`stroke-dasharray none`);
    const pStr = pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    this.cmds.push(`polygon ${pStr}`);
  }

  text(x, y, str, { size = 12, color = '#000', bold = false, mono = false, align = 'left' } = {}) {
    const font = mono ? (bold ? FONT_MONO_BOLD : FONT_MONO) : (bold ? FONT_SANS_BOLD : FONT_SANS);
    // Approximate width for simple right/center placement since MVG text uses left baseline
    let tx = x;
    const avgChar = mono ? size * 0.6 : size * 0.54;
    const estW = String(str).length * avgChar;
    if (align === 'center') tx = x - estW / 2;
    else if (align === 'right') tx = x - estW;

    this.cmds.push(`font "${font}"`);
    this.cmds.push(`font-size ${size}`);
    this.cmds.push(`fill "${color}"`);
    this.cmds.push(`stroke none`);
    this.cmds.push(`stroke-dasharray none`);
    this.cmds.push(`text ${tx.toFixed(1)},${y.toFixed(1)} '${esc(str)}'`);
  }

  render(name) {
    const pngPath = path.join(OUT_DIR, `${name}.png`);
    const mvgContent = this.cmds.join('\n');
    execFileSync('convert', ['-size', `${this.w}x${this.h}`, `xc:${this.bg}`, '-draw', mvgContent, pngPath]);
    return pngPath;
  }
}

function drawMiniChart(c, x, y, w, h, title, bandLabel, bars, accPts, compPts, dark = true) {
  const bg = dark ? '#111827' : '#ffffff';
  const hdrBg = dark ? '#1e293b' : '#f1f5f9';
  const border = dark ? '#334155' : '#94a3b8';
  const txt = dark ? '#f8fafc' : '#0f172a';
  const subTxt = dark ? '#94a3b8' : '#475569';
  const grid = dark ? '#1e293b' : '#e2e8f0';
  const barFill = dark ? '#1e40af' : '#bae6fd';
  const barStroke = dark ? '#60a5fa' : '#0284c7';
  const accColor = dark ? '#f87171' : '#dc2626';
  const compColor = dark ? '#2dd4bf' : '#0f766e';

  c.rect(x, y, w, h, { fill: bg, stroke: border, sw: 1.2, rx: 6 });
  c.rect(x, y, w, 24, { fill: hdrBg, stroke: border, sw: 1, rx: 4 });
  c.text(x + 10, y + 16, bandLabel, { size: 10, color: txt, bold: true });
  c.text(x + w / 2, y + 42, title, { size: 11, color: txt, bold: true, align: 'center' });

  const px = x + 44;
  const py = y + 56;
  const pw = w - 88;
  const ph = h - 86;
  const maxBar = Math.max(...bars, 10);
  const maxAcc = Math.max(...accPts, ...(compPts || [0]), 10);
  const slot = pw / bars.length;

  c.line(px, py, px + pw, py, { stroke: grid, dash: '2 2' });
  c.line(px, py + ph * 0.33, px + pw, py + ph * 0.33, { stroke: grid, dash: '2 2' });
  c.line(px, py + ph * 0.66, px + pw, py + ph * 0.66, { stroke: grid, dash: '2 2' });
  c.rect(px, py, pw, ph, { fill: 'none', stroke: border, sw: 1 });

  c.text(px - 5, py + 8, String(maxBar), { size: 9, color: barStroke, mono: true, align: 'right' });
  c.text(px - 5, py + ph, '0', { size: 9, color: barStroke, mono: true, align: 'right' });
  c.text(px + pw + 5, py + 8, String(maxAcc), { size: 9, color: accColor, mono: true, align: 'left' });
  c.text(px + pw + 5, py + ph, '0', { size: 9, color: accColor, mono: true, align: 'left' });

  bars.forEach((v, i) => {
    const bh = (v / maxBar) * ph;
    const bx = px + i * slot + slot * 0.16;
    const bw = Math.max(3, slot * 0.68);
    const by = py + ph - bh;
    c.rect(bx, by, bw, bh, { fill: barFill, stroke: barStroke, sw: 1 });
  });

  if (compPts && compPts.length) {
    const pts = compPts.map((v, i) => [px + (i + 0.5) * slot, py + ph - (v / maxAcc) * ph]);
    c.polyline(pts, { stroke: compColor, sw: 2, dash: '4 3' });
  }

  const aPts = accPts.map((v, i) => [px + (i + 0.5) * slot, py + ph - (v / maxAcc) * ph]);
  c.polyline(aPts, { stroke: accColor, sw: 2.2 });

  aPts.forEach(([cx, cy], i) => {
    if (i % 2 === 0 || i === aPts.length - 1) {
      c.polygon([[cx, cy - 3.5], [cx + 3.5, cy], [cx, cy + 3.5], [cx - 3.5, cy]], {
        fill: bg,
        stroke: accColor,
        sw: 1.4,
      });
    }
  });

  c.text(px, py + ph + 14, '28-Nov 00:00', { size: 8, color: subTxt, mono: true });
  c.text(px + pw / 2, py + ph + 14, '29-Nov 00:00', { size: 8, color: subTxt, mono: true, align: 'center' });
  c.text(px + pw, py + ph + 14, '29-Nov 18:00', { size: 8, color: subTxt, mono: true, align: 'right' });
}

// FIGURE 1: Main Dark Mode Dashboard
{
  const c = new MvgCanvas(1280, 760, '#090d16');
  c.rect(0, 0, 210, 760, { fill: '#111827', stroke: '#334155', sw: 1 });
  c.text(18, 34, 'Athena Contest', { size: 16, color: '#f8fafc', bold: true });
  c.text(18, 52, 'N1MM+, DXLog & Win-Test', { size: 10.5, color: '#94a3b8' });
  c.line(0, 68, 210, 68, { stroke: '#334155' });

  c.rect(12, 84, 186, 36, { fill: '#3b82f6', rx: 5 });
  c.text(26, 107, 'Band Grid', { size: 12, color: '#ffffff', bold: true });
  c.text(26, 145, 'Contest Comparison', { size: 12, color: '#cbd5e1' });
  c.text(26, 180, 'Operator Analytics', { size: 12, color: '#cbd5e1' });
  c.text(26, 215, 'Rate & Goal Pace', { size: 12, color: '#cbd5e1' });
  c.text(26, 250, 'Live QSO Stream', { size: 12, color: '#cbd5e1' });
  c.text(26, 285, 'PyQt5 Desktop App', { size: 12, color: '#cbd5e1' });

  c.rect(12, 568, 186, 32, { fill: '#3b82f6', rx: 5 });
  c.text(26, 588, 'Download PyQt5 (.zip)', { size: 11, color: '#ffffff', bold: true });
  c.rect(12, 610, 186, 32, { fill: '#1e293b', stroke: '#334155', rx: 5 });
  c.text(26, 630, 'UDP Stream (:12060) ON', { size: 11, color: '#e2e8f0', bold: true });
  c.rect(12, 652, 186, 32, { fill: '#1e293b', stroke: '#334155', rx: 5 });
  c.text(26, 672, 'Switch to Light Mode', { size: 11, color: '#e2e8f0', bold: true });
  c.rect(12, 694, 186, 32, { fill: '#1e293b', stroke: '#334155', rx: 5 });
  c.text(26, 714, 'Customize Theme Colors', { size: 11, color: '#e2e8f0', bold: true });

  c.rect(210, 0, 1070, 46, { fill: '#111827', stroke: '#334155' });
  c.text(228, 28, 'cqww2026.s3db / 2026-11-28 CQWWCW (N1MM+)', { size: 12, color: '#f8fafc', mono: true, bold: true });
  c.rect(1025, 9, 98, 28, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(1074, 27, 'Open .s3db', { size: 11, color: '#f8fafc', bold: true, align: 'center' });
  c.rect(1132, 9, 132, 28, { fill: '#3b82f6', rx: 4 });
  c.text(1198, 27, 'Download PyQt5', { size: 11, color: '#ffffff', bold: true, align: 'center' });

  c.rect(210, 46, 1070, 42, { fill: '#0f172a', stroke: '#334155' });
  c.rect(218, 54, 246, 26, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.rect(220, 56, 78, 22, { fill: '#3b82f6', rx: 3 });
  c.text(259, 71, 'N1MM+', { size: 9.5, color: '#ffffff', bold: true, align: 'center' });
  c.text(335, 71, 'DXLog', { size: 9.5, color: '#cbd5e1', bold: true, align: 'center' });
  c.text(418, 71, 'Win-Test', { size: 9.5, color: '#cbd5e1', bold: true, align: 'center' });

  c.rect(470, 54, 150, 26, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(478, 71, '2026 CQWWCW', { size: 9.5, color: '#f8fafc', bold: true });
  c.text(626, 71, 'vs', { size: 9.5, color: '#94a3b8' });
  c.rect(642, 54, 158, 26, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(650, 71, '2025 (Win-Test)', { size: 9.5, color: '#2dd4bf' });

  c.rect(806, 54, 48, 26, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(830, 71, '2 min', { size: 9.5, color: '#f8fafc', mono: true, align: 'center' });
  c.rect(860, 54, 58, 26, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(889, 71, 'QSOs', { size: 9.5, color: '#f8fafc', align: 'center' });
  c.rect(924, 54, 60, 26, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(954, 71, 'Scaling', { size: 9.5, color: '#f8fafc', align: 'center' });
  ['Total', '28', '21', '14', '7', '3,5'].forEach((lbl, idx) => {
    const bx = 992 + idx * 45;
    c.rect(bx, 54, 40, 26, { fill: '#3b82f6', rx: 4 });
    c.text(bx + 20, 71, lbl, { size: 10, color: '#fff', bold: true, align: 'center' });
  });

  drawMiniChart(c, 224, 102, 338, 294, '28 MHz : QSO', '2026-11-28 CQWWCW, Band: 28', [4,8,16,54,28,14,4,0,2,18,44,32,20,8], [4,12,28,82,110,124,128,128,130,148,192,224,244,252], [3,9,22,60,92,108,112,112,115,134,168,195,212,220], true);
  drawMiniChart(c, 576, 102, 338, 294, '14 MHz : QSO', '2026-11-28 CQWWCW, Band: 14', [8,42,20,16,22,8,40,12,4,2,18,38,16,32], [8,50,70,86,108,116,156,168,172,174,192,230,246,278], [6,34,55,74,94,104,132,144,148,150,165,198,215,244], true);
  drawMiniChart(c, 928, 102, 338, 294, '3,5 MHz : QSO', '2026-11-28 CQWWCW, Band: 3,5', [52,14,12,28,10,18,2,0,0,0,46,12,8,4], [52,66,78,106,116,134,136,136,136,136,182,194,202,206], [42,58,72,96,108,124,126,126,126,128,162,175,184,190], true);
  drawMiniChart(c, 224, 410, 338, 294, '21 MHz : QSO', '2026-11-28 CQWWCW, Band: 21', [38,12,26,34,18,8,2,0,2,14,28,22,12,10], [38,50,76,110,128,136,138,138,140,154,182,204,216,226], [30,44,68,94,110,118,120,120,122,138,160,180,192,202], true);
  drawMiniChart(c, 576, 410, 338, 294, '7 MHz : QSO', '2026-11-28 CQWWCW, Band: 7', [62,22,28,16,6,12,4,4,6,2,48,14,4,2], [62,84,112,128,134,146,150,154,160,162,210,224,228,230], [50,72,96,112,120,130,134,136,140,142,182,196,204,208], true);
  drawMiniChart(c, 928, 410, 338, 294, 'ALL BANDS TOTAL', '2026-11-28 CQWWCW, Total of all bands', [68,54,48,66,42,58,34,12,8,38,78,56,48,30], [68,122,170,236,278,336,370,382,390,428,506,562,610,640], [55,105,152,208,248,296,326,336,344,378,442,492,535,565], true);

  c.rect(210, 718, 1070, 42, { fill: '#111827', stroke: '#334155' });
  c.text(228, 743, 'Next update:', { size: 11, color: '#cbd5e1' });
  c.rect(305, 732, 140, 14, { fill: '#1e293b', stroke: '#475569', rx: 3 });
  c.rect(306, 733, 96, 12, { fill: '#3b82f6', rx: 2 });
  c.text(454, 743, '42s', { size: 11, color: '#cbd5e1', mono: true });
  c.rect(490, 727, 96, 24, { fill: '#1e293b', stroke: '#475569', rx: 4 });
  c.text(538, 743, 'Update now!', { size: 11, color: '#f8fafc', bold: true, align: 'center' });
  c.text(1260, 743, '1,284 QSOs · 2 min poll · Comparing 2025-11-29 CQWWCW (Win-Test)', { size: 11, color: '#94a3b8', mono: true, align: 'right' });

  c.render('fig1_main_dashboard_dark');
}

// FIGURE 2: Light Mode + Contest Comparison
{
  const c = new MvgCanvas(1200, 720, '#f8fafc');
  c.rect(24, 20, 1152, 44, { fill: '#ffffff', stroke: '#cbd5e1', rx: 6 });
  c.text(44, 47, 'Contest Comparison View (Cross-Program: N1MM+ vs Win-Test)', { size: 15, color: '#0f172a', bold: true });
  c.text(1156, 47, '2026 CQWWCW (N1MM+) vs 2025 CQWWCW (Win-Test)', { size: 11, color: '#475569', mono: true, align: 'right' });

  const kpis = [
    [24, 'Ongoing Contest', '1,284', '2026 CQWWCW (N1MM+) · QSOs', '#0f172a', '#64748b'],
    [316, 'Older Comparison', '1,124', '2025 CQWWCW (Win-Test) · QSOs', '#0f172a', '#64748b'],
    [608, 'Net Variance', '+160', '+14.2% ahead of Win-Test baseline', '#16a34a', '#16a34a'],
    [900, 'Peak Hourly Rate', '82 / hr', '42 active hours logged', '#0f172a', '#64748b'],
  ];
  kpis.forEach(([kx, lbl, val, sub, vc, sc]) => {
    c.rect(kx, 80, 274, 84, { fill: '#ffffff', stroke: '#cbd5e1', rx: 6 });
    c.text(kx + 18, 104, lbl, { size: 11, color: '#64748b' });
    c.text(kx + 18, 136, val, { size: 22, color: vc, mono: true, bold: true });
    c.text(kx + 18, 154, sub, { size: 11, color: sc });
  });

  drawMiniChart(c, 24, 180, 1152, 290, 'ALL BANDS ACCUMULATED COMPARISON : QSOs', 'Elapsed Contest Hours (Solid Red = 2026 N1MM+, Dashed Teal = 2025 Win-Test)', [68,54,48,66,42,58,34,12,8,38,78,56,48,30,44,62,51,38], [68,122,170,236,278,336,370,382,390,428,506,562,610,640,684,746,797,835], [55,105,152,208,248,296,326,336,344,378,442,492,535,565,602,654,698,732], false);

  c.rect(24, 486, 1152, 214, { fill: '#ffffff', stroke: '#cbd5e1', rx: 6 });
  c.rect(24, 486, 1152, 34, { fill: '#f1f5f9', stroke: '#cbd5e1', rx: 4 });
  c.text(46, 508, 'Band', { size: 12, color: '#334155', bold: true });
  c.text(320, 508, 'Current (QSOs)', { size: 12, color: '#334155', bold: true, align: 'right' });
  c.text(540, 508, 'Older (QSOs)', { size: 12, color: '#334155', bold: true, align: 'right' });
  c.text(750, 508, 'Delta', { size: 12, color: '#334155', bold: true, align: 'right' });
  c.text(950, 508, 'Change %', { size: 12, color: '#334155', bold: true, align: 'right' });
  c.text(1150, 508, 'Peak Rate', { size: 12, color: '#334155', bold: true, align: 'right' });

  const rows = [
    ['28 MHz (10m)', '252', '220', '+32', '+14.5%', '54/hr', false],
    ['21 MHz (15m)', '226', '202', '+24', '+11.9%', '34/hr', false],
    ['14 MHz (20m)', '278', '244', '+34', '+13.9%', '42/hr', false],
    ['7 MHz (40m)', '230', '208', '+22', '+10.6%', '62/hr', false],
    ['All Bands Total', '1,284', '1,124', '+160', '+14.2%', '82/hr', true],
  ];
  rows.forEach(([band, cur, old, dlt, pct, pk, bold], idx) => {
    const ry = 544 + idx * 36;
    if (bold) {
      c.rect(25, ry - 20, 1150, 32, { fill: '#f8fafc' });
    }
    c.text(46, ry, band, { size: 12, color: '#0f172a', bold: true });
    c.text(320, ry, cur, { size: 12, color: '#0f172a', mono: true, bold, align: 'right' });
    c.text(540, ry, old, { size: 12, color: '#64748b', mono: true, bold, align: 'right' });
    c.text(750, ry, dlt, { size: 12, color: '#16a34a', mono: true, bold, align: 'right' });
    c.text(950, ry, pct, { size: 12, color: '#0f172a', mono: true, bold, align: 'right' });
    c.text(1150, ry, pk, { size: 12, color: '#0f172a', mono: true, bold, align: 'right' });
    if (idx < rows.length - 1) c.line(24, ry + 12, 1176, ry + 12, { stroke: '#e2e8f0' });
  });

  c.render('fig2_light_mode_comparison');
}

// FIGURE 3: Scaling & Theme Dialogs
{
  const c = new MvgCanvas(1200, 580, '#f1f5f9');
  c.rect(30, 24, 600, 532, { fill: '#ffffff', stroke: '#64748b', sw: 1.5, rx: 8 });
  c.rect(30, 24, 600, 40, { fill: '#0f172a', rx: 6 });
  c.text(50, 49, 'Define Window Scaling', { size: 14, color: '#ffffff', bold: true });
  c.text(50, 90, 'X-axis setting (date / UTC)', { size: 12, color: '#334155', bold: true });

  const xOpts = [
    ['Auto time scale, based on active band', true],
    ['Auto time scale, based on all bands (widest)', false],
    ['Rounded to nearest full day, based on active band', false],
    ['Manual, fixed time period (Start / End UTC)', false],
  ];
  xOpts.forEach(([lbl, chk], idx) => {
    const cy = 112 + idx * 24;
    c.circle(62, cy, 6, { fill: chk ? '#2563eb' : 'none', stroke: chk ? '#2563eb' : '#64748b', sw: 1.5 });
    c.text(78, cy + 4, lbl, { size: 12, color: '#0f172a' });
  });

  c.rect(78, 202, 220, 28, { fill: '#f8fafc', stroke: '#cbd5e1', rx: 4 });
  c.text(88, 220, '2026-11-28 00:00', { size: 11, color: '#475569', mono: true });
  c.rect(314, 202, 220, 28, { fill: '#f8fafc', stroke: '#cbd5e1', rx: 4 });
  c.text(324, 220, '2026-11-30 00:00', { size: 11, color: '#475569', mono: true });

  c.line(50, 248, 610, 248, { stroke: '#e2e8f0' });
  c.text(50, 274, 'Y-axis setting (Score / QSO / Mult / Points)', { size: 12, color: '#334155', bold: true });
  c.circle(62, 298, 6, { fill: '#2563eb', stroke: '#2563eb' });
  c.text(78, 302, 'Auto', { size: 12, color: '#0f172a' });
  c.circle(152, 298, 6, { fill: 'none', stroke: '#64748b', sw: 1.5 });
  c.text(168, 302, 'Manual, fixed max value', { size: 12, color: '#0f172a' });

  c.rect(50, 320, 265, 165, { fill: '#f8fafc', stroke: '#cbd5e1', rx: 6 });
  c.text(64, 342, 'Hourly Limits (Band)', { size: 11, color: '#334155', bold: true });
  [['Band score', '10000'], ['Band QSO', '200'], ['Band mult', '20'], ['Band point', '500']].forEach(([k, v], i) => {
    const ry = 368 + i * 28;
    c.text(64, ry, k, { size: 11, color: '#475569' });
    c.rect(210, ry - 15, 90, 22, { fill: '#fff', stroke: '#cbd5e1', rx: 3 });
    c.text(292, ry, v, { size: 11, color: '#0f172a', mono: true, align: 'right' });
  });

  c.rect(335, 320, 275, 165, { fill: '#f8fafc', stroke: '#cbd5e1', rx: 6 });
  c.text(349, 342, 'Accumulated Limits (Total)', { size: 11, color: '#334155', bold: true });
  [['Total score', '5000000'], ['Total QSO', '5000'], ['Total mult', '1000'], ['Total point', '5000']].forEach(([k, v], i) => {
    const ry = 368 + i * 28;
    c.text(349, ry, k, { size: 11, color: '#475569' });
    c.rect(505, ry - 15, 90, 22, { fill: '#fff', stroke: '#cbd5e1', rx: 3 });
    c.text(587, ry, v, { size: 11, color: '#0f172a', mono: true, align: 'right' });
  });

  c.rect(50, 504, 14, 14, { fill: '#2563eb', rx: 2 });
  c.text(72, 516, 'Show point values above bars', { size: 12, color: '#0f172a' });
  c.rect(505, 502, 105, 32, { fill: '#2563eb', rx: 5 });
  c.text(557, 523, 'Apply Scaling', { size: 12, color: '#ffffff', bold: true, align: 'center' });

  // Right Dialog: Theme Customizer
  c.rect(656, 24, 514, 532, { fill: '#111827', stroke: '#334155', sw: 1.5, rx: 8 });
  c.rect(656, 24, 514, 40, { fill: '#1e293b', rx: 6 });
  c.text(676, 49, 'Theme & High-Contrast Colors', { size: 14, color: '#f8fafc', bold: true });
  c.text(676, 90, 'Quick Presets', { size: 11, color: '#94a3b8', bold: true });

  const presets = [
    [676, 102, 'Athena Classic Light', false],
    [920, 102, 'High-Contrast Night', true],
    [676, 148, 'Amber DX Scope', false],
    [920, 148, 'Crisp Paper Print', false],
  ];
  presets.forEach(([px, py, pname, sel]) => {
    c.rect(px, py, 228, 36, { fill: '#1e293b', stroke: sel ? '#3b82f6' : '#475569', sw: sel ? 1.8 : 1, rx: 5 });
    c.text(px + 14, py + 23, pname, { size: 12, color: '#f8fafc', bold: true });
  });

  c.text(676, 218, 'Custom Chart & Interface Swatches', { size: 11, color: '#94a3b8', bold: true });
  const swatches = [
    ['Primary UI Accent', '#3b82f6'],
    ['Hourly Bar Fill', '#1e40af'],
    ['Accumulated Curve', '#f87171'],
    ['Older Contest Comparison', '#2dd4bf'],
    ['Goal Pace Trajectory', '#fbbf24'],
  ];
  swatches.forEach(([lbl, hex], i) => {
    const sy = 232 + i * 44;
    c.rect(676, sy, 472, 36, { fill: '#090d16', stroke: '#334155', rx: 4 });
    c.text(692, sy + 23, lbl, { size: 12, color: '#e2e8f0' });
    c.text(1076, sy + 23, hex, { size: 11, color: '#94a3b8', mono: true, align: 'right' });
    c.rect(1090, sy + 7, 44, 22, { fill: hex, rx: 3 });
  });
  c.rect(1038, 502, 110, 32, { fill: '#3b82f6', rx: 5 });
  c.text(1093, 523, 'Apply Colors', { size: 12, color: '#ffffff', bold: true, align: 'center' });

  c.render('fig3_scaling_theme_dialogs');
}

// FIGURE 4: Architecture & Switchable Pipeline
{
  const c = new MvgCanvas(1200, 560, '#ffffff');
  c.text(600, 38, 'Switchable Pipeline: N1MM+ (.s3db), DXLog.net (.dxn), Win-Test (.adi/.log/.csv) & UDP', { size: 16, color: '#0f172a', bold: true, align: 'center' });

  c.rect(40, 66, 290, 104, { fill: '#eff6ff', stroke: '#2563eb', sw: 1.8, rx: 8 });
  c.text(58, 92, 'N1MM Logger+ (.s3db)', { size: 13.5, color: '#1e3a8a', bold: true });
  c.text(58, 114, 'Tables: ContestInstance, DXLOG', { size: 10.5, color: '#1e40af', mono: true });
  c.text(58, 134, 'Multi-contest SQLite database', { size: 10.5, color: '#334155' });
  c.text(58, 152, 'Read-only URI + lock-safe copy', { size: 10.5, color: '#334155' });

  c.rect(40, 184, 290, 104, { fill: '#f0fdfa', stroke: '#0f766e', sw: 1.8, rx: 8 });
  c.text(58, 210, 'DXLog.net (.dxn)', { size: 13.5, color: '#134e4a', bold: true });
  c.text(58, 232, 'Tables: QSO / QSOs, Contest', { size: 10.5, color: '#0f766e', mono: true });
  c.text(58, 252, 'Automatic schema detection', { size: 10.5, color: '#334155' });
  c.text(58, 270, 'Supports Mult1/2/3 & band maps', { size: 10.5, color: '#334155' });

  c.rect(40, 302, 290, 104, { fill: '#faf5ff', stroke: '#7c3aed', sw: 1.8, rx: 8 });
  c.text(58, 328, 'Win-Test Exports (.adi/.log/.csv)', { size: 13.5, color: '#4c1d95', bold: true });
  c.text(58, 350, 'MAKELOG -> ADIF, Cabrillo, CSV', { size: 10.5, color: '#6d28d9', mono: true });
  c.text(58, 370, 'Reads APP_WINTEST_POINTS & bands', { size: 10.5, color: '#334155' });
  c.text(58, 388, 'Prefix/band mult fallback', { size: 10.5, color: '#334155' });

  c.rect(40, 420, 290, 104, { fill: '#fffbeb', stroke: '#d97706', sw: 1.8, rx: 8 });
  c.text(58, 446, 'Real-Time UDP Broadcast', { size: 13.5, color: '#78350f', bold: true });
  c.text(58, 468, 'UDP Port 12060 (<contactinfo>)', { size: 10.5, color: '#b45309', mono: true });
  c.text(58, 488, 'Instant QSO ingestion (N1MM+/DXLog)', { size: 10.5, color: '#334155' });
  c.text(58, 506, 'Combined with 2m / 5m poll timer', { size: 10.5, color: '#334155' });

  c.line(330, 118, 430, 230, { stroke: '#475569', sw: 2 });
  c.line(330, 236, 430, 265, { stroke: '#475569', sw: 2 });
  c.line(330, 354, 430, 310, { stroke: '#475569', sw: 2 });
  c.line(330, 472, 430, 355, { stroke: '#475569', sw: 2 });

  c.rect(430, 170, 320, 244, { fill: '#0f172a', stroke: '#334155', sw: 2, rx: 10 });
  c.text(590, 206, 'Athena Normalization Engine', { size: 15, color: '#ffffff', bold: true, align: 'center' });
  c.text(454, 238, '1. Switchable Format Detector', { size: 12, color: '#cbd5e1' });
  c.text(454, 264, '2. Band Normalization (1.8 - 28 MHz)', { size: 12, color: '#cbd5e1' });
  c.text(454, 290, '3. UTC Hourly & Accumulated Buckets', { size: 12, color: '#cbd5e1' });
  c.text(454, 316, '4. Elapsed-Hour Contest Alignment', { size: 12, color: '#cbd5e1' });
  c.text(454, 342, '5. Operator & Goal Pace Metrics', { size: 12, color: '#cbd5e1' });
  c.text(454, 380, 'db_reader.py / n1mmParser.ts', { size: 11, color: '#60a5fa', mono: true });

  c.line(750, 240, 860, 146, { stroke: '#475569', sw: 2 });
  c.line(750, 292, 860, 292, { stroke: '#475569', sw: 2 });
  c.line(750, 344, 860, 438, { stroke: '#475569', sw: 2 });

  c.rect(860, 90, 300, 112, { fill: '#f8fafc', stroke: '#475569', sw: 1.5, rx: 8 });
  c.text(880, 120, 'PyQt5 Desktop App (.exe)', { size: 14, color: '#0f172a', bold: true });
  c.text(880, 144, 'Native QPainter dual-axis charts', { size: 11, color: '#475569' });
  c.text(880, 166, 'Built via build_exe.bat', { size: 11, color: '#2563eb', mono: true });

  c.rect(860, 236, 300, 112, { fill: '#f8fafc', stroke: '#475569', sw: 1.5, rx: 8 });
  c.text(880, 266, 'Web Analytics Dashboard', { size: 14, color: '#0f172a', bold: true });
  c.text(880, 290, 'SQLite WASM + ADIF/Cabrillo parser', { size: 11, color: '#475569' });
  c.text(880, 312, 'Zero-install multi-logger view', { size: 11, color: '#475569' });

  c.rect(860, 382, 300, 112, { fill: '#f8fafc', stroke: '#475569', sw: 1.5, rx: 8 });
  c.text(880, 412, 'Cross-Logger Comparison', { size: 14, color: '#0f172a', bold: true });
  c.text(880, 436, 'Compare ongoing vs older contest', { size: 11, color: '#475569' });
  c.text(880, 458, 'N1MM+ vs DXLog vs Win-Test', { size: 11, color: '#475569' });

  c.render('fig4_architecture_dataflow');
}

// FIGURE 5: Operator Analytics & Live Stream
{
  const c = new MvgCanvas(1200, 540, '#090d16');
  c.rect(24, 24, 560, 492, { fill: '#111827', stroke: '#334155', rx: 8 });
  c.text(44, 56, 'Operator Performance & Band Share', { size: 15, color: '#f8fafc', bold: true });
  c.rect(44, 76, 520, 32, { fill: '#1e293b' });
  c.text(58, 96, 'Operator', { size: 11, color: '#cbd5e1', bold: true });
  c.text(190, 96, 'QSOs', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(270, 96, 'Share', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(355, 96, 'Points', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(445, 96, 'Run %', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(550, 96, 'Top Band', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });

  const ops = [
    ['DL1ABC', '524', '40.8%', '1,148', '76%', '14 MHz'],
    ['DL2XYZ', '418', '32.6%', '912', '71%', '28 MHz'],
    ['DK4OP', '342', '26.6%', '764', '68%', '7 MHz'],
  ];
  ops.forEach(([op, q, sh, pts, run, b], i) => {
    const ry = 136 + i * 44;
    c.text(58, ry, op, { size: 12, color: '#f8fafc', mono: true, bold: true });
    c.text(190, ry, q, { size: 12, color: '#f8fafc', mono: true, align: 'right' });
    c.text(270, ry, sh, { size: 12, color: '#f8fafc', mono: true, align: 'right' });
    c.text(355, ry, pts, { size: 12, color: '#f8fafc', mono: true, align: 'right' });
    c.text(445, ry, run, { size: 12, color: '#f8fafc', mono: true, align: 'right' });
    c.text(550, ry, b, { size: 12, color: '#f8fafc', mono: true, align: 'right' });
    if (i < 2) c.line(44, ry + 16, 564, ry + 16, { stroke: '#1e293b' });
  });

  c.text(44, 286, 'UDP Broadcast Configuration (Port 12060)', { size: 13, color: '#cbd5e1', bold: true });
  c.rect(44, 302, 520, 190, { fill: '#090d16', stroke: '#334155', rx: 6 });
  [
    ['<contactinfo>', '#60a5fa', 60],
    ['<timestamp>2026-11-29 14:22:18</timestamp>', '#e2e8f0', 76],
    ['<call>K1LZ</call>', '#e2e8f0', 76],
    ['<band>14</band>  <mode>CW</mode>', '#e2e8f0', 76],
    ['<points>3</points>  <ismultiplier1>1</ismultiplier1>', '#e2e8f0', 76],
    ['<operator>DL1ABC</operator>', '#e2e8f0', 76],
    ['</contactinfo>', '#60a5fa', 60],
  ].forEach(([line, col, lx], i) => {
    c.text(lx, 328 + i * 20, line, { size: 11, color: col, mono: true });
  });
  c.text(60, 476, 'Compatible with N1MM+ and DXLog.net UDP broadcasts.', { size: 11, color: '#94a3b8' });

  c.rect(610, 24, 566, 492, { fill: '#111827', stroke: '#334155', rx: 8 });
  c.text(630, 56, 'Real-Time QSO Stream', { size: 15, color: '#f8fafc', bold: true });
  c.rect(1026, 36, 130, 26, { fill: '#16a34a', rx: 4 });
  c.text(1091, 53, 'Streaming Active', { size: 11, color: '#ffffff', bold: true, align: 'center' });

  c.rect(630, 76, 526, 32, { fill: '#1e293b' });
  c.text(642, 96, 'UTC Timestamp', { size: 11, color: '#cbd5e1', bold: true });
  c.text(802, 96, 'Callsign', { size: 11, color: '#cbd5e1', bold: true });
  c.text(905, 96, 'Band', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(965, 96, 'Mode', { size: 11, color: '#cbd5e1', bold: true, align: 'center' });
  c.text(1020, 96, 'Pts', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(1070, 96, 'Mult', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });
  c.text(1142, 96, 'Op', { size: 11, color: '#cbd5e1', bold: true, align: 'right' });

  const qsos = [
    ['2026-11-29 14:22:18', 'K1LZ', '14 MHz', 'CW', '3', '1', 'DL1ABC'],
    ['2026-11-29 14:21:44', 'JA1BOK', '21 MHz', 'CW', '3', '0', 'DL2XYZ'],
    ['2026-11-29 14:21:09', 'PY2AA', '28 MHz', 'CW', '3', '1', 'DL2XYZ'],
    ['2026-11-29 14:20:32', 'G3PQA', '14 MHz', 'CW', '1', '0', 'DL1ABC'],
    ['2026-11-29 14:19:58', 'VE3RZ', '21 MHz', 'CW', '3', '0', 'DL1ABC'],
    ['2026-11-29 14:19:12', 'OH2BH', '7 MHz', 'CW', '1', '0', 'DK4OP'],
    ['2026-11-29 14:18:45', 'W6YX', '28 MHz', 'CW', '3', '1', 'DL2XYZ'],
    ['2026-11-29 14:18:02', 'VK2IA', '14 MHz', 'CW', '3', '1', 'DL1ABC'],
  ];
  qsos.forEach(([ts, call, b, m, p, mu, op], i) => {
    const ry = 136 + i * 42;
    c.text(642, ry, ts, { size: 11, color: '#94a3b8', mono: true });
    c.text(802, ry, call, { size: 11.5, color: i === 0 ? '#60a5fa' : '#f8fafc', mono: true, bold: true });
    c.text(905, ry, b, { size: 11, color: '#e2e8f0', mono: true, align: 'right' });
    c.text(965, ry, m, { size: 11, color: '#e2e8f0', mono: true, align: 'center' });
    c.text(1020, ry, p, { size: 11, color: '#e2e8f0', mono: true, align: 'right' });
    c.text(1070, ry, mu, { size: 11, color: '#e2e8f0', mono: true, align: 'right' });
    c.text(1142, ry, op, { size: 11, color: '#e2e8f0', mono: true, align: 'right' });
    if (i < qsos.length - 1) c.line(630, ry + 14, 1156, ry + 14, { stroke: '#1e293b' });
  });

  c.render('fig5_live_stream_operators');
}

console.log('Successfully rendered all 5 PNG figures.');
