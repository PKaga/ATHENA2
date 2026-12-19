# Athena Contest Analytics — N1MM+, DXLog.net & Win-Test (PyQt5)

A high-contrast PyQt5 desktop analytics suite modeled after Athena with switchable database and comparison support for **N1MM Logger+ (`.s3db`)**, **DXLog.net (`.dxn`)**, and **Win-Test** exports (`.adi`, `.adif`, `.log`/`.cbr`, `.csv`/`.txt`), plus real-time UDP broadcast streaming.

## Features
- **Switchable N1MM+, DXLog.net & Win-Test Reader (`db_reader.py`)**: Switch seamlessly between N1MM+ `.s3db`, DXLog.net `.dxn`, and Win-Test ADIF/Cabrillo/CSV contest logs with automatic format detection and lock-safe shadow copying.
- **Athena Multi-Band Dual-Axis Charts (`charts.py`)**: Hourly bar rate (left Y-axis) + accumulated total with diamond markers (right Y-axis) + optional older contest comparison overlay & goal pace curve.
- **Historical Contest Comparison**: Load a previous contest from the same or an older `.s3db` file and align it hour-by-hour against the ongoing contest.
- **Real-Time Streaming & Auto-Refresh (`udp_stream.py`)**: Listens on N1MM+ UDP Broadcast Port `12060` (`<contactinfo>` XML) for instant QSO streaming, paired with a configurable 2-minute or 5-minute poll timer and countdown bar.
- **Dark / Light Mode & Custom Theme Colors (`theme.py`)**: Instant high-contrast Dark/Light toggle plus customizable accent, bar, accumulated line, comparison line, and goal colors.
- **Athena Scaling & Goal Dialogs (`dialogs.py`)**: Full X-axis time-window rules and Y-axis hourly/accumulated manual overrides.

## Quick Start

```bash
cd python_app
pip install -r requirements.txt
python main.py
```

## Build Standalone Windows `.exe`

Double-click `build_exe.bat` (or run it from Command Prompt inside `python_app\`):

```bat
build_exe.bat
```

It creates an isolated virtual environment, installs `PyQt5` and `PyInstaller`, and outputs `dist\AthenaContestAnalytics.exe`.
