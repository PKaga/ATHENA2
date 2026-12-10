from dataclasses import dataclass, field
from datetime import datetime, timedelta
import os
import shutil
import sqlite3
import tempfile
from typing import Dict, List, Literal, Optional, Tuple


LoggerFormat = Literal["n1mm", "dxlog"]

BAND_ORDER = ["1.8", "3.5", "7", "14", "21", "28"]


def normalize_band(raw_band) -> str:
    if raw_band is None:
        return "Other"
    s = str(raw_band).strip().replace(",", ".")
    try:
        val = float(s)
        if val in (1.8, 160):
            return "1.8"
        if val in (3.5, 80):
            return "3.5"
        if val in (7.0, 40):
            return "7"
        if val in (14.0, 20):
            return "14"
        if val in (21.0, 15):
            return "21"
        if val in (28.0, 10):
            return "28"
        if val in (50.0, 6):
            return "50"
        if 1800 <= val <= 2000:
            return "1.8"
        if 3500 <= val <= 4000:
            return "3.5"
        if 7000 <= val <= 7300:
            return "7"
        if 14000 <= val <= 14350:
            return "14"
        if 21000 <= val <= 21450:
            return "21"
        if 28000 <= val <= 29700:
            return "28"
    except ValueError:
        pass
    mapping = {
        "160M": "1.8",
        "80M": "3.5",
        "40M": "7",
        "20M": "14",
        "15M": "21",
        "10M": "28",
    }
    return mapping.get(s.upper(), s)


@dataclass
class ContestMeta:
    contest_nr: int
    contest_name: str
    start_date: str
    db_path: str
    source_format: LoggerFormat = "n1mm"

    @property
    def label(self) -> str:
        date_part = self.start_date[:10] if self.start_date else "Unknown"
        tag = "DXLog" if self.source_format == "dxlog" else "N1MM+"
        return f"{date_part} {self.contest_name} ({tag})".strip()


@dataclass
class QsoRecord:
    ts: datetime
    band: str
    call: str
    mode: str
    points: int
    mults: int
    operator: str
    freq: float = 0.0
    country: str = ""
    is_run: bool = True


@dataclass
class HourlyBucket:
    hour_index: int
    hour_dt: datetime
    qsos: int = 0
    points: int = 0
    mults: int = 0
    score: int = 0
    acc_qsos: int = 0
    acc_points: int = 0
    acc_mults: int = 0
    acc_score: int = 0


@dataclass
class ContestDataset:
    meta: ContestMeta
    qsos: List[QsoRecord] = field(default_factory=list)
    start_dt: Optional[datetime] = None
    end_dt: Optional[datetime] = None
    bands: List[str] = field(default_factory=list)
    hourly_by_band: Dict[str, List[HourlyBucket]] = field(default_factory=dict)
    hourly_total: List[HourlyBucket] = field(default_factory=list)

    def total_metric(self, metric: str, band: str = "ALL") -> int:
        series = self.hourly_total if band == "ALL" else self.hourly_by_band.get(band, [])
        if not series:
            return 0
        last = series[-1]
        if metric == "QSOs":
            return last.acc_qsos
        if metric == "Points":
            return last.acc_points
        if metric == "Multipliers":
            return last.acc_mults
        return last.acc_score


def _open_sqlite_readonly(db_path: str) -> Tuple[sqlite3.Connection, Optional[str]]:
    """Open N1MM+ .s3db or DXLog .dxn safely even if the logger holds a write lock."""
    try:
        uri = f"file:{os.path.abspath(db_path)}?mode=ro"
        conn = sqlite3.connect(uri, uri=True, timeout=2.0)
        conn.execute("SELECT name FROM sqlite_master LIMIT 1").fetchone()
        return conn, None
    except sqlite3.OperationalError:
        fd, tmp_path = tempfile.mkstemp(suffix=".sqlite", prefix="athena_ro_")
        os.close(fd)
        shutil.copy2(db_path, tmp_path)
        conn = sqlite3.connect(tmp_path)
        return conn, tmp_path


def _parse_ts(raw_ts) -> Optional[datetime]:
    if raw_ts is None:
        return None
    # Handle .NET / Windows ticks or Unix epoch if DXLog stored numeric timestamps
    if isinstance(raw_ts, (int, float)):
        if raw_ts > 600_000_000_000_000_000:
            # .NET ticks since 0001-01-01
            return datetime(1, 1, 1) + timedelta(microseconds=raw_ts / 10)
        if raw_ts > 1_000_000_000:
            return datetime.utcfromtimestamp(raw_ts)
    cleaned = str(raw_ts).strip().replace("T", " ")
    for fmt in (
        "%Y-%m-%d %H:%M:%S.%f",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%d.%m.%Y %H:%M:%S",
        "%Y%m%d %H%M%S",
        "%Y%m%d %H%M",
    ):
        try:
            return datetime.strptime(cleaned[:26], fmt)
        except ValueError:
            continue
    return None


def _is_truthy_mult(val) -> int:
    if val is None:
        return 0
    if isinstance(val, (int, float)):
        return 1 if val > 0 else 0
    s = str(val).strip().lower()
    if s in ("", "0", "false", "no", "none"):
        return 0
    return 1


def detect_db_format(db_path: str) -> LoggerFormat:
    ext = os.path.splitext(db_path)[1].lower()
    conn, tmp_path = _open_sqlite_readonly(db_path)
    try:
        tables = {
            row[0].upper()
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        if "DXLOG" in tables:
            return "n1mm"
        if "QSO" in tables or "QSOS" in tables:
            return "dxlog"
    finally:
        conn.close()
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
    return "dxlog" if ext == ".dxn" else "n1mm"


def list_contests_in_db(db_path: str, preferred_format: Optional[LoggerFormat] = None) -> List[ContestMeta]:
    if not os.path.exists(db_path):
        return []
    conn, tmp_path = _open_sqlite_readonly(db_path)
    contests: List[ContestMeta] = []
    try:
        cur = conn.cursor()
        tables = {
            row[0].upper(): row[0]
            for row in cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }

        # Check N1MM+ schema first if present
        if "DXLOG" in tables and (preferred_format != "dxlog" or ("QSO" not in tables and "QSOS" not in tables)):
            if "CONTESTINSTANCE" in tables:
                ci_tbl = tables["CONTESTINSTANCE"]
                dx_tbl = tables["DXLOG"]
                cols = {r[1].lower() for r in cur.execute(f"PRAGMA table_info({ci_tbl})")}
                nr_col = "ContestNR" if "contestnr" in cols else "ContestId"
                name_col = "ContestName" if "contestname" in cols else "Name"
                date_col = "StartDate" if "startdate" in cols else None

                if date_col:
                    rows = cur.execute(
                        f"""
                        SELECT DISTINCT c.{nr_col}, c.{name_col}, c.{date_col}
                        FROM {ci_tbl} c
                        INNER JOIN {dx_tbl} d ON d.ContestNR = c.{nr_col}
                        ORDER BY c.{date_col} DESC
                        """
                    ).fetchall()
                else:
                    rows = cur.execute(
                        f"""
                        SELECT DISTINCT c.{nr_col}, c.{name_col}, MIN(d.TS)
                        FROM {ci_tbl} c
                        INNER JOIN {dx_tbl} d ON d.ContestNR = c.{nr_col}
                        GROUP BY c.{nr_col}, c.{name_col}
                        ORDER BY MIN(d.TS) DESC
                        """
                    ).fetchall()
                for nr, name, sdate in rows:
                    contests.append(
                        ContestMeta(
                            contest_nr=int(nr),
                            contest_name=str(name or f"Contest {nr}"),
                            start_date=str(sdate or ""),
                            db_path=db_path,
                            source_format="n1mm",
                        )
                    )
            else:
                dx_tbl = tables["DXLOG"]
                rows = cur.execute(
                    f"""
                    SELECT ContestNR, COALESCE(ContestName, 'Contest ' || ContestNR), MIN(TS)
                    FROM {dx_tbl}
                    GROUP BY ContestNR
                    ORDER BY MIN(TS) DESC
                    """
                ).fetchall()
                for nr, name, sdate in rows:
                    contests.append(
                        ContestMeta(
                            contest_nr=int(nr),
                            contest_name=str(name),
                            start_date=str(sdate or ""),
                            db_path=db_path,
                            source_format="n1mm",
                        )
                    )
            return contests

        # DXLog.net (.dxn) SQLite schema
        qso_tbl = tables.get("QSO") or tables.get("QSOS")
        if qso_tbl:
            qcols = {r[1].lower(): r[1] for r in cur.execute(f"PRAGMA table_info({qso_tbl})")}
            ts_col = qcols.get("qsotime") or qcols.get("timestamp") or qcols.get("ts") or qcols.get("date")
            min_ts = ""
            if ts_col:
                row = cur.execute(f"SELECT MIN({ts_col}) FROM {qso_tbl}").fetchone()
                if row and row[0]:
                    parsed = _parse_ts(row[0])
                    min_ts = parsed.strftime("%Y-%m-%d %H:%M:%S") if parsed else str(row[0])

            contest_name = os.path.splitext(os.path.basename(db_path))[0]
            for meta_tbl_key in ("CONTEST", "INFO", "HEADER", "PROPERTIES", "CONFIG"):
                if meta_tbl_key in tables:
                    mtbl = tables[meta_tbl_key]
                    mcols = {r[1].lower(): r[1] for r in cur.execute(f"PRAGMA table_info({mtbl})")}
                    cname_col = mcols.get("contestname") or mcols.get("contest") or mcols.get("name")
                    if cname_col:
                        crow = cur.execute(f"SELECT {cname_col} FROM {mtbl} LIMIT 1").fetchone()
                        if crow and crow[0]:
                            contest_name = str(crow[0])
                            break
                    elif "key" in mcols and "value" in mcols:
                        crow = cur.execute(
                            f"SELECT {mcols['value']} FROM {mtbl} WHERE lower({mcols['key']}) IN ('contest','contestname','name') LIMIT 1"
                        ).fetchone()
                        if crow and crow[0]:
                            contest_name = str(crow[0])
                            break

            contests.append(
                ContestMeta(
                    contest_nr=1,
                    contest_name=contest_name,
                    start_date=min_ts,
                    db_path=db_path,
                    source_format="dxlog",
                )
            )
    finally:
        conn.close()
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
    return contests


def build_hourly_series(
    qsos: List[QsoRecord],
    meta: ContestMeta,
) -> ContestDataset:
    if not qsos:
        return ContestDataset(meta=meta)

    qsos_sorted = sorted(qsos, key=lambda q: q.ts)
    min_dt = qsos_sorted[0].ts.replace(minute=0, second=0, microsecond=0)
    max_dt = qsos_sorted[-1].ts.replace(minute=0, second=0, microsecond=0)
    total_hours = max(1, int((max_dt - min_dt).total_seconds() // 3600) + 1)

    present_bands = sorted(
        {q.band for q in qsos_sorted},
        key=lambda b: BAND_ORDER.index(b) if b in BAND_ORDER else 99,
    )

    hourly_total: List[HourlyBucket] = [
        HourlyBucket(hour_index=i, hour_dt=min_dt + timedelta(hours=i))
        for i in range(total_hours)
    ]
    hourly_by_band: Dict[str, List[HourlyBucket]] = {
        b: [
            HourlyBucket(hour_index=i, hour_dt=min_dt + timedelta(hours=i))
            for i in range(total_hours)
        ]
        for b in present_bands
    }

    for q in qsos_sorted:
        idx = int((q.ts.replace(minute=0, second=0, microsecond=0) - min_dt).total_seconds() // 3600)
        idx = max(0, min(total_hours - 1, idx))
        hourly_total[idx].qsos += 1
        hourly_total[idx].points += q.points
        hourly_total[idx].mults += q.mults

        b_bucket = hourly_by_band[q.band][idx]
        b_bucket.qsos += 1
        b_bucket.points += q.points
        b_bucket.mults += q.mults

    acc_q = acc_p = acc_m = 0
    for bucket in hourly_total:
        acc_q += bucket.qsos
        acc_p += bucket.points
        acc_m += bucket.mults
        bucket.acc_qsos = acc_q
        bucket.acc_points = acc_p
        bucket.acc_mults = acc_m
        prev_score = hourly_total[bucket.hour_index - 1].acc_score if bucket.hour_index > 0 else 0
        bucket.acc_score = acc_p * max(1, acc_m)
        bucket.score = max(0, bucket.acc_score - prev_score)

    for b, buckets in hourly_by_band.items():
        bq = bp = bm = 0
        for bucket in buckets:
            bq += bucket.qsos
            bp += bucket.points
            bm += bucket.mults
            bucket.acc_qsos = bq
            bucket.acc_points = bp
            bucket.acc_mults = bm
            prev_score = buckets[bucket.hour_index - 1].acc_score if bucket.hour_index > 0 else 0
            bucket.acc_score = bp * max(1, bm)
            bucket.score = max(0, bucket.acc_score - prev_score)

    return ContestDataset(
        meta=meta,
        qsos=qsos_sorted,
        start_dt=min_dt,
        end_dt=max_dt + timedelta(hours=1),
        bands=present_bands,
        hourly_by_band=hourly_by_band,
        hourly_total=hourly_total,
    )


def load_contest_dataset(meta: ContestMeta) -> ContestDataset:
    conn, tmp_path = _open_sqlite_readonly(meta.db_path)
    qsos: List[QsoRecord] = []
    try:
        cur = conn.cursor()
        tables = {
            row[0].upper(): row[0]
            for row in cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }

        if meta.source_format == "dxlog" or ("DXLOG" not in tables and ("QSO" in tables or "QSOS" in tables)):
            qso_tbl = tables.get("QSO") or tables.get("QSOS")
            if not qso_tbl:
                return build_hourly_series([], meta)
            cols = {r[1].lower(): r[1] for r in cur.execute(f"PRAGMA table_info({qso_tbl})")}

            def pick(*names, default="''"):
                for n in names:
                    if n in cols:
                        return cols[n]
                return default

            ts_expr = pick("qsotime", "timestamp", "ts", "datetime", "date", default="''")
            time_extra = pick("time", default="NULL")
            band_expr = pick("band", "freq", default="'14'")
            call_expr = pick("callsign", "call", default="''")
            mode_expr = pick("mode", default="'CW'")
            pts_expr = pick("points", "pts", default="1")
            m1_expr = pick("mult1", "ismult1", "m1", "ismultiplier1", default="0")
            m2_expr = pick("mult2", "ismult2", "m2", "ismultiplier2", default="0")
            m3_expr = pick("mult3", "ismult3", "m3", "ismultiplier3", default="0")
            op_expr = pick("operator", "op", "opcall", default="'OP1'")
            freq_expr = pick("freq", "frequency", default="0")
            pfx_expr = pick("dxcc", "countryprefix", "country", default="''")
            run_expr = pick("run", "isrun", "isrunqso", default="1")

            rows = cur.execute(
                f"SELECT {ts_expr}, {time_extra}, {band_expr}, {call_expr}, {mode_expr}, {pts_expr}, "
                f"{m1_expr}, {m2_expr}, {m3_expr}, {op_expr}, {freq_expr}, {pfx_expr}, {run_expr} "
                f"FROM {qso_tbl} ORDER BY {ts_expr} ASC"
            ).fetchall()

            for row in rows:
                raw_ts = f"{row[0]} {row[1]}" if row[1] and " " not in str(row[0]) else row[0]
                dt = _parse_ts(raw_ts)
                if not dt:
                    continue
                mults = _is_truthy_mult(row[6]) + _is_truthy_mult(row[7]) + _is_truthy_mult(row[8])
                try:
                    pts = int(float(row[5] or 0))
                except ValueError:
                    pts = 1
                try:
                    freq = float(row[10] or 0.0)
                except ValueError:
                    freq = 0.0
                qsos.append(
                    QsoRecord(
                        ts=dt,
                        band=normalize_band(row[2]),
                        call=str(row[3] or "").strip().upper(),
                        mode=str(row[4] or "CW").strip().upper(),
                        points=pts,
                        mults=mults,
                        operator=str(row[9] or "OP1").strip().upper() or "OP1",
                        freq=freq,
                        country=str(row[11] or "").strip().upper(),
                        is_run=_is_truthy_mult(row[12]) == 1,
                    )
                )
        else:
            cols = {r[1].lower() for r in cur.execute("PRAGMA table_info(DXLOG)")}
            sel_cols = ["TS", "Band", "Call", "Mode", "Points"]
            sel_cols.append("IsMultiplier1" if "ismultiplier1" in cols else "0")
            sel_cols.append("IsMultiplier2" if "ismultiplier2" in cols else "0")
            sel_cols.append("IsMultiplier3" if "ismultiplier3" in cols else "0")
            sel_cols.append("Operator" if "operator" in cols else "''")
            sel_cols.append("Freq" if "freq" in cols else "0")
            sel_cols.append("CountryPrefix" if "countryprefix" in cols else "''")
            sel_cols.append("IsRunQSO" if "isrunqso" in cols else "1")

            rows = cur.execute(
                f"SELECT {', '.join(sel_cols)} FROM DXLOG WHERE ContestNR = ? ORDER BY TS ASC",
                (meta.contest_nr,),
            ).fetchall()

            for row in rows:
                dt = _parse_ts(row[0])
                if not dt:
                    continue
                mults = int(bool(row[5])) + int(bool(row[6])) + int(bool(row[7]))
                qsos.append(
                    QsoRecord(
                        ts=dt,
                        band=normalize_band(row[1]),
                        call=str(row[2] or "").strip().upper(),
                        mode=str(row[3] or "CW").strip().upper(),
                        points=int(row[4] or 0),
                        mults=mults,
                        operator=str(row[8] or "OP1").strip().upper() or "OP1",
                        freq=float(row[9] or 0.0),
                        country=str(row[10] or "").strip().upper(),
                        is_run=bool(row[11]) if row[11] is not None else True,
                    )
                )
    finally:
        conn.close()
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)

    return build_hourly_series(qsos, meta)
