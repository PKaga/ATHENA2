from datetime import datetime, timedelta
import os
import random
import sqlite3
import sys
from PyQt5.QtGui import QIcon
from PyQt5.QtWidgets import QApplication

from db_reader import detect_db_format
from main_window import AthenaMainWindow


def resource_path(rel_path: str) -> str:
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel_path)


def ensure_sample_n1mm_db(db_path: str) -> str:
    """Create a realistic sample N1MM+ .s3db SQLite file if none exists for immediate exploration."""
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    if os.path.exists(db_path):
        return db_path

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE ContestInstance (
            ContestNR INTEGER PRIMARY KEY,
            ContestName TEXT,
            StartDate TEXT
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE DXLOG (
            TS TEXT,
            Call TEXT,
            Freq REAL,
            Band TEXT,
            Mode TEXT,
            Points INTEGER,
            IsMultiplier1 INTEGER,
            IsMultiplier2 INTEGER,
            IsMultiplier3 INTEGER,
            Operator TEXT,
            ContestNR INTEGER,
            CountryPrefix TEXT,
            IsRunQSO INTEGER
        )
        """
    )

    contests = [
        (1, "CQWWCW", "2026-11-28 00:00:00", datetime(2026, 11, 28, 0, 0, 0), 42),
        (2, "CQWWCW", "2025-11-29 00:00:00", datetime(2025, 11, 29, 0, 0, 0), 99),
    ]
    ops = ["DL1ABC", "DL2XYZ", "DK4OP"]
    prefixes = ["K", "JA", "DL", "G", "UA", "VE", "PY", "VK", "F", "I", "EA", "OH"]

    for nr, name, sdate, start_dt, seed in contests:
        rng = random.Random(seed)
        cur.execute("INSERT INTO ContestInstance VALUES (?, ?, ?)", (nr, name, sdate))
        rows = []
        hours_span = 42 if nr == 1 else 48
        for h in range(hours_span):
            utc_hr = h % 24
            band_weights = {
                "28": 45 if 9 <= utc_hr <= 16 else 3,
                "21": 55 if 8 <= utc_hr <= 18 else 6,
                "14": 60 if 6 <= utc_hr <= 21 else 18,
                "7": 48 if (utc_hr >= 19 or utc_hr <= 7) else 8,
                "3.5": 42 if (utc_hr >= 20 or utc_hr <= 6) else 2,
                "1.8": 16 if (utc_hr >= 21 or utc_hr <= 5) else 0,
            }
            if 1 <= utc_hr <= 4 and h > 20:
                for b in band_weights:
                    band_weights[b] = int(band_weights[b] * 0.1)

            for band, avg_rate in band_weights.items():
                count = max(0, int(rng.gauss(avg_rate * (1.06 if nr == 1 else 0.96), max(2, avg_rate * 0.25))))
                for _ in range(count):
                    ts = start_dt + timedelta(hours=h, minutes=rng.randint(0, 59), seconds=rng.randint(0, 59))
                    pfx = rng.choice(prefixes)
                    call = f"{pfx}{rng.randint(1, 9)}{chr(65 + rng.randint(0, 25))}{chr(65 + rng.randint(0, 25))}"
                    pts = 3 if pfx in ("K", "JA", "PY", "VK", "VE") else 1
                    m1 = 1 if rng.random() < 0.08 else 0
                    m2 = 1 if rng.random() < 0.05 else 0
                    rows.append(
                        (
                            ts.strftime("%Y-%m-%d %H:%M:%S"),
                            call,
                            float(band) * 1000.0 + rng.uniform(10, 60),
                            band,
                            "CW",
                            pts,
                            m1,
                            m2,
                            0,
                            rng.choice(ops),
                            nr,
                            pfx,
                            1 if rng.random() < 0.7 else 0,
                        )
                    )
        cur.executemany("INSERT INTO DXLOG VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)

    conn.commit()
    conn.close()
    return db_path


def ensure_sample_dxlog_db(db_path: str) -> str:
    """Create a realistic sample DXLog.net .dxn SQLite database for immediate switching."""
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    if os.path.exists(db_path):
        return db_path

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE Contest (
            ContestName TEXT,
            StartDate TEXT
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE QSO (
            QSOID INTEGER PRIMARY KEY AUTOINCREMENT,
            QSOTime TEXT,
            Callsign TEXT,
            Freq REAL,
            Band TEXT,
            Mode TEXT,
            Points INTEGER,
            Mult1 TEXT,
            Mult2 TEXT,
            Operator TEXT,
            DXCC TEXT,
            Run INTEGER
        )
        """
    )
    cur.execute("INSERT INTO Contest VALUES (?, ?)", ("CQWWCW", "2026-11-28 00:00:00"))

    rng = random.Random(7731)
    start_dt = datetime(2026, 11, 28, 0, 0, 0)
    ops = ["DL1ABC", "DL2XYZ", "DK4OP"]
    prefixes = ["K", "JA", "DL", "G", "UA", "VE", "PY", "VK", "F", "I", "EA", "OH"]
    band_map = {"28": "10", "21": "15", "14": "20", "7": "40", "3.5": "80", "1.8": "160"}
    rows = []

    for h in range(42):
        utc_hr = h % 24
        band_weights = {
            "28": 48 if 9 <= utc_hr <= 16 else 4,
            "21": 52 if 8 <= utc_hr <= 18 else 6,
            "14": 64 if 6 <= utc_hr <= 21 else 16,
            "7": 45 if (utc_hr >= 19 or utc_hr <= 7) else 7,
            "3.5": 38 if (utc_hr >= 20 or utc_hr <= 6) else 2,
            "1.8": 14 if (utc_hr >= 21 or utc_hr <= 5) else 0,
        }
        for band, avg_rate in band_weights.items():
            count = max(0, int(rng.gauss(avg_rate, max(2, avg_rate * 0.22))))
            for _ in range(count):
                ts = start_dt + timedelta(hours=h, minutes=rng.randint(0, 59), seconds=rng.randint(0, 59))
                pfx = rng.choice(prefixes)
                call = f"{pfx}{rng.randint(1, 9)}{chr(65 + rng.randint(0, 25))}{chr(65 + rng.randint(0, 25))}"
                pts = 3 if pfx in ("K", "JA", "PY", "VK", "VE") else 1
                m1 = pfx if rng.random() < 0.08 else ""
                m2 = str(rng.randint(1, 40)) if rng.random() < 0.05 else ""
                rows.append(
                    (
                        ts.strftime("%Y-%m-%d %H:%M:%S"),
                        call,
                        float(band) * 1000.0 + rng.uniform(10, 60),
                        band_map[band],
                        "CW",
                        pts,
                        m1,
                        m2,
                        rng.choice(ops),
                        pfx,
                        1 if rng.random() < 0.74 else 0,
                    )
                )

    cur.executemany(
        "INSERT INTO QSO (QSOTime, Callsign, Freq, Band, Mode, Points, Mult1, Mult2, Operator, DXCC, Run) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rows,
    )
    conn.commit()
    conn.close()
    return db_path


def ensure_sample_wintest_adif(adif_path: str) -> str:
    """Create a realistic sample Win-Test ADIF export for comparison and exploration."""
    os.makedirs(os.path.dirname(adif_path), exist_ok=True)
    if os.path.exists(adif_path):
        return adif_path

    rng = random.Random(20251129)
    start_dt = datetime(2025, 11, 29, 0, 0, 0)
    ops = ["DL1ABC", "DL2XYZ", "DK4OP"]
    prefixes = ["K", "JA", "DL", "G", "UA", "VE", "PY", "VK", "F", "I", "EA", "OH"]
    adif_band = {"28": "10M", "21": "15M", "14": "20M", "7": "40M", "3.5": "80M", "1.8": "160M"}

    lines = [
        "Win-Test ADIF Export Sample",
        "<ADIF_VER:5>3.1.0",
        "<CONTEST_ID:6>CQWWCW",
        "<EOH>",
    ]
    for h in range(44):
        utc_hr = h % 24
        band_weights = {
            "28": 40 if 9 <= utc_hr <= 16 else 2,
            "21": 46 if 8 <= utc_hr <= 18 else 5,
            "14": 54 if 6 <= utc_hr <= 21 else 14,
            "7": 42 if (utc_hr >= 19 or utc_hr <= 7) else 6,
            "3.5": 35 if (utc_hr >= 20 or utc_hr <= 6) else 2,
            "1.8": 12 if (utc_hr >= 21 or utc_hr <= 5) else 0,
        }
        for band, avg_rate in band_weights.items():
            count = max(0, int(rng.gauss(avg_rate, max(2, avg_rate * 0.24))))
            for _ in range(count):
                ts = start_dt + timedelta(hours=h, minutes=rng.randint(0, 59), seconds=rng.randint(0, 59))
                pfx = rng.choice(prefixes)
                call = f"{pfx}{rng.randint(1, 9)}{chr(65 + rng.randint(0, 25))}{chr(65 + rng.randint(0, 25))}"
                pts = 3 if pfx in ("K", "JA", "PY", "VK", "VE") else 1
                op = rng.choice(ops)
                b_str = adif_band[band]
                freq_mhz = f"{float(band) + rng.uniform(0.01, 0.06):.3f}"
                lines.append(
                    f"<QSO_DATE:8>{ts.strftime('%Y%m%d')}"
                    f"<TIME_ON:6>{ts.strftime('%H%M%S')}"
                    f"<CALL:{len(call)}>{call}"
                    f"<BAND:{len(b_str)}>{b_str}"
                    f"<FREQ:{len(freq_mhz)}>{freq_mhz}"
                    f"<MODE:2>CW"
                    f"<APP_WINTEST_POINTS:1>{pts}"
                    f"<OPERATOR:{len(op)}>{op}"
                    f"<EOR>"
                )

    with open(adif_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    return adif_path


def main() -> int:
    app = QApplication(sys.argv)
    for icon_name in ("app_icon.png", "app_icon.ico"):
        icon_file = resource_path(icon_name)
        if os.path.exists(icon_file):
            app.setWindowIcon(QIcon(icon_file))
            break
    base_dir = os.path.join(os.path.expanduser("~"), ".athena_n1mm")
    n1mm_db = ensure_sample_n1mm_db(os.path.join(base_dir, "cqww_sample.s3db"))
    dxlog_db = ensure_sample_dxlog_db(os.path.join(base_dir, "cqww_sample.dxn"))
    wintest_log = ensure_sample_wintest_adif(os.path.join(base_dir, "cqww_2025_wintest.adi"))

    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        cli_db = sys.argv[1]
        fmt = detect_db_format(cli_db)
        if fmt == "dxlog":
            dxlog_db = cli_db
        elif fmt == "wintest":
            wintest_log = cli_db
        else:
            n1mm_db = cli_db

    win = AthenaMainWindow(
        initial_n1mm_db=n1mm_db,
        initial_dxlog_db=dxlog_db,
        initial_wintest_log=wintest_log,
    )
    win.show()
    return app.exec_()


if __name__ == "__main__":
    sys.exit(main())
