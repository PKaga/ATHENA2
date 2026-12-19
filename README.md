<img width="1920" height="1040" alt="image" src="https://github.com/user-attachments/assets/5b7e4a6f-5ea6-4bc2-aede-51c8feb18673" />


Athena Contest Analytics — N1MM+ & DXLog.net (PyQt5)
A high-contrast PyQt5 desktop analytics suite modeled after Athena with switchable database support for N1MM Logger+ (.s3db) and DXLog.net (.dxn) SQLite contest logs, plus real-time UDP broadcast streaming.

Features
- Switchable N1MM+ & DXLog.net SQLite Reader (db_reader.py): Switch seamlessly between N1MM+ .s3db (ContestInstance, DXLOG) and DXLog.net .dxn (QSO / QSOs, Contest) databases with automatic schema detection and lock-safe shadow copying.
- Athena Multi-Band Dual-Axis Charts (charts.py): Hourly bar rate (left Y-axis) + accumulated total with diamond markers (right Y-axis) + optional older contest comparison overlay & goal pace curve.
- Historical Contest Comparison: Load a previous contest from the same or an older .s3db file and align it hour-by-hour against the ongoing contest.
- Real-Time Streaming & Auto-Refresh (udp_stream.py): Listens on N1MM+ UDP Broadcast Port 12060 (<contactinfo> XML) for instant QSO streaming, paired with a configurable 2-minute or 5-minute poll timer and countdown bar.
- Dark / Light Mode & Custom Theme Colors (theme.py): Instant high-contrast Dark/Light toggle plus customizable accent, bar, accumulated line, comparison line, and goal colors.
Athena Scaling & Goal Dialogs (dialogs.py): Full X-axis time-window rules and Y-axis hourly/accumulated manual overrides.

Quickstart:

cd python_app
pip install -r requirements.txt
python main.py

A usermanual is included as word document.

