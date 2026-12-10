from datetime import datetime
import socket
import threading
import xml.etree.ElementTree as ET
from PyQt5.QtCore import QObject, pyqtSignal
from db_reader import QsoRecord, normalize_band


class N1MMUdpListener(QObject):
    """Listens for N1MM Logger+ UDP Broadcast <contactinfo> XML packets on port 12060."""

    qso_received = pyqtSignal(object)
    status_changed = pyqtSignal(str)

    def __init__(self, port: int = 12060, parent=None):
        super().__init__(parent)
        self.port = port
        self._running = False
        self._thread = None
        self._sock = None

    def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._thread = threading.Thread(target=self._listen_loop, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._running = False
        if self._sock:
            try:
                self._sock.close()
            except OSError:
                pass
            self._sock = None
        self.status_changed.emit("UDP Listener Stopped")

    def _listen_loop(self) -> None:
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("0.0.0.0", self.port))
            sock.settimeout(1.0)
            self._sock = sock
            self.status_changed.emit(f"UDP Streaming Active (:{self.port})")
        except OSError as exc:
            self.status_changed.emit(f"UDP Port {self.port} unavailable: {exc}")
            self._running = False
            return

        while self._running:
            try:
                data, _ = sock.recvfrom(8192)
                qso = parse_n1mm_xml(data.decode("utf-8", errors="ignore"))
                if qso:
                    self.qso_received.emit(qso)
            except socket.timeout:
                continue
            except OSError:
                break


def parse_n1mm_xml(xml_text: str) -> QsoRecord | None:
    if "<contactinfo>" not in xml_text:
        return None
    try:
        root = ET.fromstring(xml_text.strip())
    except ET.ParseError:
        return None

    def text(tag: str, default: str = "") -> str:
        el = root.find(tag)
        return el.text.strip() if el is not None and el.text else default

    ts_raw = text("timestamp")
    try:
        ts = datetime.strptime(ts_raw[:19], "%Y-%m-%d %H:%M:%S")
    except ValueError:
        ts = datetime.utcnow()

    mult1 = 1 if text("ismultiplier1", "0") in ("1", "True", "true") else 0
    mult2 = 1 if text("ismultiplier2", "0") in ("1", "True", "true") else 0
    mult3 = 1 if text("ismultiplier3", "0") in ("1", "True", "true") else 0

    try:
        points = int(float(text("points", "1")))
    except ValueError:
        points = 1

    try:
        freq = float(text("rxfreq", "0")) / 100.0
    except ValueError:
        freq = 0.0

    return QsoRecord(
        ts=ts,
        band=normalize_band(text("band", "14")),
        call=text("call", "UNKNOWN").upper(),
        mode=text("mode", "CW").upper(),
        points=points,
        mults=mult1 + mult2 + mult3,
        operator=text("operator", "OP1").upper(),
        freq=freq,
        country=text("countryprefix", "").upper(),
        is_run=text("isrunqso", "1") == "1",
    )
