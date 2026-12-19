import JSZip from 'jszip';

import pyMain from '../../python_app/main.py?raw';
import pyMainWindow from '../../python_app/main_window.py?raw';
import pyDbReader from '../../python_app/db_reader.py?raw';
import pyCharts from '../../python_app/charts.py?raw';
import pyDialogs from '../../python_app/dialogs.py?raw';
import pyTheme from '../../python_app/theme.py?raw';
import pyUdpStream from '../../python_app/udp_stream.py?raw';
import pyRequirements from '../../python_app/requirements.txt?raw';
import pyBuildBat from '../../python_app/build_exe.bat?raw';
import pyReadme from '../../python_app/README.md?raw';

export const PYTHON_FILES: Array<{ name: string; content: string; summary: string }> = [
  { name: 'main.py', content: pyMain, summary: 'Application entry point & sample .s3db / .dxn / Win-Test generators' },
  { name: 'main_window.py', content: pyMainWindow, summary: 'PyQt5 main window, N1MM+/DXLog/Win-Test switcher, sidebar & views' },
  { name: 'db_reader.py', content: pyDbReader, summary: 'N1MM+ (.s3db), DXLog (.dxn) & Win-Test (.adi/.log/.csv) reader' },
  { name: 'charts.py', content: pyCharts, summary: 'QPainter dual-axis Athena chart canvas & comparison overlay' },
  { name: 'dialogs.py', content: pyDialogs, summary: 'Define Window Scaling, Goal Pace & Theme Color dialogs' },
  { name: 'theme.py', content: pyTheme, summary: 'Dark/Light mode presets, QSettings & high-contrast QSS' },
  { name: 'udp_stream.py', content: pyUdpStream, summary: 'N1MM+/DXLog UDP Port 12060 <contactinfo> XML listener' },
  { name: 'requirements.txt', content: pyRequirements, summary: 'PyQt5>=5.15.9 dependency specification' },
  { name: 'build_exe.bat', content: pyBuildBat, summary: 'Windows batch script to compile standalone .exe via PyInstaller' },
  { name: 'README.md', content: pyReadme, summary: 'Installation, usage, and .exe build guide' },
];

export async function downloadPyQt5Bundle(): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder('athena_n1mm_pyqt5');
  if (folder) {
    for (const f of PYTHON_FILES) {
      folder.file(f.name, f.content);
    }
    for (const assetName of ['app_icon.png', 'app_icon.ico']) {
      try {
        const res = await fetch(`/${assetName}`);
        if (res.ok) {
          folder.file(assetName, await res.arrayBuffer());
        }
      } catch {
        // ignore if offline
      }
    }
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'athena_n1mm_pyqt5.zip';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
