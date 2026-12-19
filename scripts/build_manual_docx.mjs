import fs from 'fs';
import path from 'path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const ASSETS_DIR = path.resolve('manual_assets');

function imgBlock(filename, widthPx, heightPx, captionText) {
  const data = fs.readFileSync(path.join(ASSETS_DIR, filename));
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 80 },
      children: [
        new ImageRun({
          data,
          type: 'png',
          transformation: {
            width: widthPx,
            height: heightPx,
          },
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: captionText,
          italics: true,
          size: 19,
          color: '475569',
        }),
      ],
    }),
  ];
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 120 },
    border: {
      bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 6 },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 32,
        color: '0F172A',
      }),
    ],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 80 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 25,
        color: '1D4ED8',
      }),
    ],
  });
}

function body(text, boldPrefix = '') {
  const children = [];
  if (boldPrefix) {
    children.push(new TextRun({ text: boldPrefix, bold: true, size: 22, color: '0F172A' }));
  }
  children.push(new TextRun({ text, size: 22, color: '1E293B' }));
  return new Paragraph({
    spacing: { after: 120, line: 276 },
    children,
  });
}

function bullet(boldPrefix, text) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 80, line: 260 },
    children: [
      new TextRun({ text: boldPrefix, bold: true, size: 21, color: '0F172A' }),
      new TextRun({ text, size: 21, color: '1E293B' }),
    ],
  });
}

function callout(title, text) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: 'EFF6FF', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: '93C5FD' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: '93C5FD' },
              left: { style: BorderStyle.SINGLE, size: 18, color: '2563EB' },
              right: { style: BorderStyle.SINGLE, size: 6, color: '93C5FD' },
            },
            margins: { top: 120, bottom: 120, left: 180, right: 160 },
            children: [
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: title, bold: true, size: 21, color: '1E3A8A' })],
              }),
              new Paragraph({
                children: [new TextRun({ text, size: 20, color: '1E293B' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function codeBlock(lines) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: '0F172A', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
              left: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
              right: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
            },
            margins: { top: 120, bottom: 120, left: 180, right: 160 },
            children: lines.map(
              (line) =>
                new Paragraph({
                  spacing: { after: 40 },
                  children: [
                    new TextRun({
                      text: line,
                      font: 'Consolas',
                      size: 19,
                      color: 'E2E8F0',
                    }),
                  ],
                })
            ),
          }),
        ],
      }),
    ],
  });
}

function simpleTable(headers, rows) {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (hdr) =>
        new TableCell({
          shading: { fill: '1E293B', type: ShadingType.CLEAR },
          margins: { top: 90, bottom: 90, left: 120, right: 120 },
          children: [
            new Paragraph({
              children: [new TextRun({ text: hdr, bold: true, size: 20, color: 'FFFFFF' })],
            }),
          ],
        })
    ),
  });

  const bodyRows = rows.map(
    (cells, idx) =>
      new TableRow({
        children: cells.map(
          (val, cIdx) =>
            new TableCell({
              shading: {
                fill: idx % 2 === 1 ? 'F8FAFC' : 'FFFFFF',
                type: ShadingType.CLEAR,
              },
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              borders: {
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                left: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: val,
                      bold: cIdx === 0,
                      size: 19,
                      color: cIdx === 0 ? '0F172A' : '334155',
                    }),
                  ],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...bodyRows],
  });
}

const doc = new Document({
  creator: 'Athena Contest Analytics',
  title: 'Athena Contest Analytics (N1MM+, DXLog.net & Win-Test) User Manual',
  description: 'User manual for the PyQt5 & Web N1MM+ / DXLog.net / Win-Test contest analytics dashboard.',
  sections: [
    {
      properties: {
        page: {
          margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  text: 'Athena Contest Analytics — N1MM+, DXLog.net & Win-Test User Manual',
                  size: 17,
                  color: '64748B',
                }),
              ],
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: 'Athena Contest Analytics  ·  Page ', size: 17, color: '64748B' }),
                new TextRun({ children: [PageNumber.CURRENT], size: 17, color: '64748B' }),
                new TextRun({ text: ' of ', size: 17, color: '64748B' }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 17, color: '64748B' }),
              ],
            }),
          ],
        }),
      },
      children: [
        // COVER PAGE
        new Paragraph({ spacing: { before: 1400 } }),
        new Paragraph({
          children: [
            new TextRun({
              text: 'USER MANUAL',
              bold: true,
              size: 22,
              color: '2563EB',
            }),
          ],
        }),
        new Paragraph({
          spacing: { before: 120, after: 160 },
          children: [
            new TextRun({
              text: 'Athena Contest Analytics',
              bold: true,
              size: 56,
              color: '0F172A',
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 360 },
          children: [
            new TextRun({
              text: 'Real-Time Graphical Rate, Multi-Band & Cross-Program Comparison Suite for N1MM Logger+ (.s3db), DXLog.net (.dxn), and Win-Test (.adi/.log/.csv)',
              size: 26,
              color: '475569',
            }),
          ],
        }),
        simpleTable(
          ['Specification', 'Details'],
          [
            ['Supported Loggers', 'N1MM Logger+ (.s3db SQLite), DXLog.net (.dxn SQLite), & Win-Test exports (.adi/.adif/.log/.cbr/.csv/.txt), switchable at runtime'],
            ['Desktop Runtime', 'Python 3.10+ with PyQt5 (standalone Windows .exe build via build_exe.bat)'],
            ['Web Companion', 'Browser-native SQLite WASM (sql.js) & ADIF/Cabrillo/CSV parser with zero install'],
            ['Real-Time Updates', 'Configurable 2-minute / 5-minute DB polling + UDP Port 12060 XML stream'],
            ['Visualizations', 'Athena dual-axis charts, cross-logger historical comparison, operator analytics & goal pace'],
            ['Themes', 'High-contrast Dark & Light modes with customizable chart/accent colors'],
          ]
        ),
        new Paragraph({ spacing: { before: 360 } }),
        callout(
          'Compatible with Microsoft Word & LibreOffice Writer',
          'This manual covers both the standalone Python / PyQt5 desktop application (and Windows .exe builder) and the interactive browser dashboard.'
        ),
        new Paragraph({ children: [new PageBreak()] }),

        // SECTION 1
        h1('1. Introduction & Key Features'),
        body(
          'Athena Contest Analytics brings the classic multi-band, dual-axis contest visualization workflow of Athena to modern amateur radio contesting across N1MM Logger+, DXLog.net, and Win-Test. Designed for high legibility during 24-hour and 48-hour operating sessions, the interface presents hourly rates alongside accumulated totals across all HF contest bands (160m through 10m).'
        ),
        bullet('Switchable Multi-Logger Support: ', 'Read directly from N1MM+ (.s3db) or DXLog.net (.dxn) SQLite databases, or load Win-Test exported logs (.adi, .log/.cbr, .csv/.txt) and switch sources at any time.'),
        bullet('Cross-Program Historical Comparison: ', 'Overlay an older contest (including prior-year Win-Test archives alongside an active N1MM+ or DXLog log) aligned by elapsed contest hour to see immediately whether you are ahead or behind pace.'),
        bullet('Automatic Refresh & Real-Time Streaming: ', 'Polls the active database safely every 2 or 5 minutes with a countdown bar, and optionally listens on UDP Port 12060 for instant <contactinfo> QSO broadcasts.'),
        bullet('High-Contrast Dark & Light Themes: ', 'Toggle between Dark and Light modes or pick custom colors for hourly bars, accumulated lines, comparison curves, and goal pace lines.'),
        bullet('Sidebar Analytics Views: ', 'Jump quickly between Band Grid, Contest Comparison, Operator Analytics, Rate & Goal Pace, and Live QSO Stream.'),

        // SECTION 2
        h1('2. Installation & Building the Windows .exe'),
        h2('2.1 Running from Python Source'),
        body(
          'Extract the downloaded athena_n1mm_pyqt5.zip archive to a folder on your computer. Ensure Python 3.10 or newer is installed, then install PyQt5 and launch main.py:'
        ),
        codeBlock([
          'cd athena_n1mm_pyqt5',
          'pip install -r requirements.txt',
          'python main.py',
        ]),
        new Paragraph({ spacing: { after: 140 } }),
        body(
          'When launched without arguments, the program automatically creates sample N1MM+ (.s3db), DXLog (.dxn), and Win-Test (.adi) logs in your user home folder (~/.athena_n1mm/) so you can explore every chart and cross-logger comparison immediately before opening your own contest log.'
        ),

        h2('2.2 Building a Standalone Windows Executable (.exe)'),
        body(
          'If you want to run the desktop application on a contest shack PC without installing Python on every machine, use the included Windows batch script build_exe.bat:'
        ),
        bullet('Step 1: ', 'Ensure Python 3.10+ is installed on your build PC with "Add Python to PATH" checked.'),
        bullet('Step 2: ', 'Double-click build_exe.bat inside the extracted folder (or run build_exe.bat from Command Prompt).'),
        bullet('Step 3: ', 'The script creates an isolated .venv_build virtual environment, installs PyQt5 and PyInstaller, and compiles a single-file GUI executable.'),
        bullet('Step 4: ', 'Find your finished program at dist\\AthenaContestAnalytics.exe.'),
        new Paragraph({ spacing: { after: 100 } }),
        callout(
          'Tip: Passing a Contest File on Launch',
          'You can pass any .s3db, .dxn, .adi, .log, or .csv file path directly to the executable or drag-and-drop a log onto AthenaContestAnalytics.exe to open it immediately.'
        ),

        // SECTION 3
        h1('3. User Interface Tour'),
        body(
          'The workspace is organized into four clean zones: a left navigation sidebar, a top control toolbar, a central analytics viewport, and a bottom refresh status bar.'
        ),
        ...imgBlock(
          'fig1_main_dashboard_dark.png',
          590,
          350,
          'Figure 1: Main Athena Contest Analytics window in High-Contrast Dark Mode showing the 3x2 Band Grid with hourly bars, accumulated diamond curves, and dashed older-contest comparison lines.'
        ),
        simpleTable(
          ['UI Region', 'Primary Controls & Purpose'],
          [
            ['Left Sidebar', 'Switch between Band Grid, Contest Comparison, Operator Analytics, Rate & Goal Pace, and Live QSO Stream. Includes UDP Stream, Light/Dark toggle, and Theme Color customizer.'],
            ['Top Toolbar', 'Switch between N1MM+ (.s3db), DXLog (.dxn), and Win-Test (.adi/.log/.csv), open contest files, select active & comparison contests, choose 2 min / 5 min poll interval, metric (QSOs/Points/Mults/Score), layout, Scaling, Goal, Stats, and band buttons.'],
            ['Central Viewport', 'Displays dual-axis band cards (28, 21, 14, 7, 3.5, 1.8 MHz and All Bands Total) or the selected deep-dive analytics view. Hover over any bar to inspect exact UTC hourly and accumulated counts.'],
            ['Bottom Update Bar', 'Displays the countdown progress bar to the next 2-minute or 5-minute database reload, an immediate "Update now!" button, total QSO count, and UDP listener status.'],
          ]
        ),

        // SECTION 4
        h1('4. Switching & Comparing Across N1MM+, DXLog.net, and Win-Test'),
        body(
          'The application supports N1MM Logger+ (.s3db), DXLog.net (.dxn), and Win-Test exported logs seamlessly. Use the Program Source selector in the top toolbar to switch your active primary logger format at any time, or load any older contest file in the comparison selector for cross-logger overlay.'
        ),
        ...imgBlock(
          'fig4_architecture_dataflow.png',
          590,
          275,
          'Figure 2: Switchable data pipeline connecting N1MM+ (.s3db), DXLog.net (.dxn), Win-Test exports (.adi/.log/.csv), and UDP Port 12060 to the Athena normalization engine.'
        ),
        h2('4.1 How Lock-Safe SQLite Reading Works (N1MM+ & DXLog)'),
        body(
          'Because N1MM+ and DXLog actively write to their SQLite database while you operate a contest, opening the file carelessly could cause database lock errors. Athena Contest Analytics opens SQLite files in read-only URI mode (?mode=ro) and automatically falls back to copying a temporary read-only snapshot if the logging software holds an exclusive write lock.'
        ),
        h2('4.2 N1MM+ & DXLog Schema Auto-Detection'),
        bullet('N1MM+ (.s3db): ', 'Reads ContestInstance and DXLOG tables, allowing you to choose from multiple contests stored inside a single .s3db file.'),
        bullet('DXLog.net (.dxn): ', 'Detects QSO / QSOs and Contest / Info / Properties tables automatically, normalizes band values (e.g., 80/40/20/15/10 or MHz), and counts Mult1 / Mult2 / Mult3 multipliers whether stored as flags or exchange strings.'),
        bullet('Auto-Switch on Open: ', 'If you click Open and select a .dxn, .s3db, or Win-Test file regardless of which mode is selected, the application detects the format automatically.'),
        h2('4.3 Win-Test Support & Exporting Logs for Comparison (.adi / .log / .csv)'),
        body(
          'Win-Test stores live contest sessions in proprietary binary .wt4 (v4+) and .wtb (v3) files whose internal binary layout is undocumented. To load or compare a Win-Test contest in Athena Contest Analytics, export the log using Win-Test’s built-in log exporter:'
        ),
        bullet('Step 1 (In Win-Test): ', 'Open your contest log and choose File -> Create log files... (or type the text command MAKELOG / WRITELOG).'),
        bullet('Step 2 (Recommended Format): ', 'Select ADIF (.adi) for the richest metadata—Athena reads <CONTEST_ID>, <QSO_DATE>, <TIME_ON>, <BAND>/<FREQ>, <MODE>, <OPERATOR>, and <APP_WINTEST_POINTS>/<POINTS>. Cabrillo (.log / .cbr) and CSV/TXT (.csv / .txt) exports are also supported.'),
        bullet('Step 3 (Multiplier Handling): ', 'If the exported ADIF or CSV omits explicit multiplier flags, Athena automatically tracks unique (band, prefix/country) multiplier pairs so Scores and Multipliers remain accurate during comparison.'),
        bullet('Step 4 (Compare Across Programs): ', 'Click "Older DB" (in the web dashboard) or "Load Older" (in the PyQt5 desktop app) and select your exported .adi, .log, or .csv file. You can immediately overlay a historical Win-Test contest against a live N1MM+ or DXLog contest.'),
        new Paragraph({ spacing: { after: 100 } }),
        callout(
          'Note on .wt4 / .wtb Binary Files',
          'If you accidentally select a native .wt4 or .wtb file, Athena displays a clear reminder explaining how to export it via MAKELOG to ADIF (.adi), Cabrillo (.log), or CSV (.csv).'
        ),

        // SECTION 5
        h1('5. Dual-Axis Charts & Historical Contest Comparison'),
        body(
          'Each band card plots two synchronized measurements over UTC contest time: hourly rate bars (read against the left Y-axis) and accumulated totals with diamond markers (read against the right Y-axis). When an older contest is selected in the "vs" dropdown, a dashed comparison curve is overlaid onto every matching band chart and the All Bands Total chart.'
        ),
        ...imgBlock(
          'fig2_light_mode_comparison.png',
          590,
          354,
          'Figure 3: Cross-program Contest Comparison view in Athena Classic Light Mode comparing an ongoing N1MM+ contest against a prior-year Win-Test baseline.'
        ),
        body(
          'Because contests occur on different calendar dates from year to year (for example, 2026-11-28 vs 2025-11-29), the comparison engine aligns the older contest by elapsed contest hour (+0h, +1h, +2h, ...) so propagation openings and sleep breaks line up accurately. Cross-program comparison works in any combination: N1MM+ vs Win-Test, DXLog vs Win-Test, N1MM+ vs DXLog, or same-logger year-over-year.'
        ),

        // SECTION 6
        h1('6. Window Scaling & Goal Pace'),
        body(
          'Click Scaling in the top toolbar to open the Define Window Scaling dialog—modeled closely after the original Athena scaling controls.'
        ),
        ...imgBlock(
          'fig3_scaling_theme_dialogs.png',
          590,
          285,
          'Figure 4: Define Window Scaling dialog (left) for X-axis UTC range and manual Y-axis limits, paired with the Theme & High-Contrast Colors dialog (right).'
        ),
        simpleTable(
          ['Setting Group', 'Options & Behavior'],
          [
            ['X-axis Setting', 'Choose Auto (active band), Auto (all bands widest), Rounded to nearest full day, or Manual fixed UTC start/end date and time.'],
            ['Y-axis Setting', 'Choose Auto (dynamic headroom rounding) or Manual fixed max values independently for Band Hourly, Total Hourly, Band Accumulated, and Total Accumulated across QSOs, Points, Multipliers, and Score.'],
            ['Show Point Values', 'Draws exact numeric totals directly above each hourly bar when bar width permits.'],
            ['Goal Pace', 'Set a target QSO, Point, Multiplier, or Score total via the Goal button or Rate & Goal Pace sidebar view to plot a diagonal target pace line across the Total chart.'],
          ]
        ),

        // SECTION 7
        h1('7. Operator Analytics & Real-Time UDP Streaming'),
        body(
          'Multi-operator stations and single operators analyzing run versus search-and-pounce (S&P) efficiency can switch to Operator Analytics or check the "Op data" box in the toolbar. Live QSO Stream displays the most recent contacts as they arrive.'
        ),
        ...imgBlock(
          'fig5_live_stream_operators.png',
          590,
          266,
          'Figure 5: Operator Performance breakdown (left) and Real-Time QSO Stream ingested via N1MM+ / DXLog UDP Port 12060 <contactinfo> XML packets (right).'
        ),
        h2('7.1 Configuring UDP Port 12060 Broadcasts'),
        bullet('In N1MM Logger+: ', 'Go to Config -> Configure Ports, Mode Control, Winkey, etc. -> Broadcast Data tab. Enable "Contacts" and set the destination port to 12060 (127.0.0.1:12060 or broadcast address).'),
        bullet('In DXLog.net: ', 'Open Options -> Configure Network / Broadcasts and enable N1MM-compatible UDP Contact Info broadcasts to 127.0.0.1 port 12060.'),
        bullet('In Athena Contest Analytics: ', 'Click "Start UDP Stream (:12060)" in the left sidebar. Newly logged QSOs appear in Live QSO Stream and increment all charts immediately without waiting for the 2-minute or 5-minute SQLite poll.'),

        // SECTION 8
        h1('8. Themes, Dark/Light Mode & Custom Colors'),
        body(
          'Long contest nights demand glare-free dark screens, while bright shack daylight or printed post-contest reports benefit from crisp light palettes. Use "Switch to Light/Dark Mode" in the sidebar for one-click toggling, or open "Customize Theme Colors" to select a preset (Athena Classic Light, High-Contrast Night, Amber DX Scope, Crisp Paper Print) or pick custom colors for every series. In the PyQt5 desktop app, theme preferences persist automatically between sessions via QSettings.'
        ),

        // SECTION 9
        h1('9. Troubleshooting & FAQ'),
        simpleTable(
          ['Question / Symptom', 'Resolution'],
          [
            ['Database appears locked while N1MM+ or DXLog is running', 'Athena automatically creates a temporary read-only snapshot if SQLite reports a lock. Ensure the file is on a readable local or mapped drive.'],
            ['Win-Test .wt4 or .wtb file cannot be opened directly', 'Native .wt4/.wtb files use a closed binary format. In Win-Test, choose File -> Create log files (MAKELOG) to export ADIF (.adi), Cabrillo (.log), or CSV (.csv), then open or compare that exported file.'],
            ['No QSOs appear in Live UDP Stream', 'Verify your logger is broadcasting Contact XML on UDP port 12060 and allow Python / AthenaContestAnalytics.exe through Windows Defender Firewall for Private networks.'],
            ['Missing bands in Band Grid', 'Click "All Bands" in the toolbar or toggle individual band buttons (1,8 / 3,5 / 7 / 14 / 21 / 28) and "Total" so they are active.'],
            ['Windows SmartScreen warning on new .exe', 'Locally compiled PyInstaller binaries are unsigned. Click "More info" -> "Run anyway", or run directly via "python main.py".'],
          ]
        ),
      ],
    },
  ],
});

const outPublic = path.resolve('public', 'Athena_Contest_Analytics_Manual.docx');
const outPyApp = path.resolve('python_app', 'Athena_Contest_Analytics_Manual.docx');

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync(outPublic, buffer);
fs.writeFileSync(outPyApp, buffer);
console.log('Generated Word/LibreOffice manual:', outPublic, `(${Math.round(buffer.length / 1024)} KB)`);
