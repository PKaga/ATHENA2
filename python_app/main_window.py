from collections import defaultdict
from datetime import datetime, timedelta
import os
import sys
from typing import Dict, List, Optional
from PyQt5.QtCore import Qt, QTimer
from PyQt5.QtGui import QFont, QIcon, QPixmap
from PyQt5.QtWidgets import (
    QButtonGroup,
    QCheckBox,
    QComboBox,
    QFileDialog,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QMainWindow,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QScrollArea,
    QStackedWidget,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from charts import AthenaChartCard, ScalingConfig
from db_reader import (
    BAND_ORDER,
    ContestDataset,
    ContestMeta,
    LoggerFormat,
    QsoRecord,
    build_hourly_series,
    detect_db_format,
    list_contests_in_db,
    load_contest_dataset,
)
from dialogs import GoalDialog, ScalingDialog, ThemeCustomizerDialog
from theme import ThemeConfig, build_stylesheet, load_theme_config, save_theme_config
from udp_stream import N1MMUdpListener


class AthenaMainWindow(QMainWindow):
    def __init__(
        self,
        initial_n1mm_db: Optional[str] = None,
        initial_dxlog_db: Optional[str] = None,
        initial_wintest_log: Optional[str] = None,
        parent=None,
    ):
        super().__init__(parent)
        self.setWindowTitle("Athena Contest Analytics (N1MM+, DXLog & Win-Test)")
        self.resize(1440, 880)
        icon_path = self._find_icon_path("app_icon.png") or self._find_icon_path("app_icon.ico")
        if icon_path:
            self.setWindowIcon(QIcon(icon_path))

        self.theme: ThemeConfig = load_theme_config()
        self.scaling: ScalingConfig = ScalingConfig()
        self.goal_target: int = 0

        self.active_logger: LoggerFormat = "n1mm"
        self.db_paths: Dict[LoggerFormat, Optional[str]] = {
            "n1mm": initial_n1mm_db,
            "dxlog": initial_dxlog_db,
            "wintest": initial_wintest_log,
        }
        self.primary_db_path: Optional[str] = initial_n1mm_db
        self.comp_db_path: Optional[str] = initial_n1mm_db
        self.primary_contests: List[ContestMeta] = []
        self.comp_contests: List[ContestMeta] = []

        self.current_dataset: Optional[ContestDataset] = None
        self.comp_dataset: Optional[ContestDataset] = None

        self.metric = "QSOs"
        self.layout_mode = "Grid"
        self.selected_bands = set(["3.5", "7", "14", "21", "28"])
        self.show_total = True
        self.show_op_data = False

        self.refresh_interval_sec = 120  # 2 minutes default
        self.seconds_remaining = self.refresh_interval_sec

        self.udp_listener = N1MMUdpListener(port=12060, parent=self)
        self.udp_listener.qso_received.connect(self._on_udp_qso)
        self.udp_listener.status_changed.connect(self._on_udp_status)

        self._build_ui()
        self._apply_theme()

        self.tick_timer = QTimer(self)
        self.tick_timer.timeout.connect(self._on_countdown_tick)
        self.tick_timer.start(1000)

        if self.primary_db_path and os.path.exists(self.primary_db_path):
            self._load_primary_db(self.primary_db_path)

    def _find_icon_path(self, filename: str) -> Optional[str]:
        base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
        candidate = os.path.join(base, filename)
        if os.path.exists(candidate):
            return candidate
        local = os.path.join(os.path.dirname(os.path.abspath(__file__)), filename)
        return local if os.path.exists(local) else None

    def _build_ui(self) -> None:
        central = QWidget(self)
        self.setCentralWidget(central)
        outer = QHBoxLayout(central)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)

        # Left Sidebar
        self.sidebar = QFrame()
        self.sidebar.setObjectName("Sidebar")
        self.sidebar.setFixedWidth(232)
        sb_layout = QVBoxLayout(self.sidebar)
        sb_layout.setContentsMargins(12, 14, 12, 14)
        sb_layout.setSpacing(6)

        brand_row = QHBoxLayout()
        brand_row.setContentsMargins(0, 0, 0, 10)
        brand_row.setSpacing(10)

        png_path = self._find_icon_path("app_icon.png")
        if png_path:
            icon_lbl = QLabel()
            pix = QPixmap(png_path).scaled(36, 36, Qt.KeepAspectRatio, Qt.SmoothTransformation)
            icon_lbl.setPixmap(pix)
            icon_lbl.setFixedSize(36, 36)
            brand_row.addWidget(icon_lbl)

        brand_text_col = QVBoxLayout()
        brand_text_col.setContentsMargins(0, 0, 0, 0)
        brand_text_col.setSpacing(1)
        brand = QLabel("Athena Contest")
        brand.setFont(QFont("Segoe UI", 13, QFont.Bold))
        brand_text_col.addWidget(brand)

        sub_brand = QLabel("N1MM+, DXLog & Win-Test")
        sub_brand.setStyleSheet("font-size: 11px; opacity: 0.72;")
        brand_text_col.addWidget(sub_brand)
        brand_row.addLayout(brand_text_col)
        brand_row.addStretch(1)
        sb_layout.addLayout(brand_row)

        self.nav_group = QButtonGroup(self)
        self.nav_group.setExclusive(True)
        nav_items = [
            (0, "Band Grid"),
            (1, "Contest Comparison"),
            (2, "Operator Analytics"),
            (3, "Rate & Goal Pace"),
            (4, "Live QSO Stream"),
        ]
        for idx, title in nav_items:
            btn = QPushButton(title)
            btn.setObjectName("NavBtn")
            btn.setCheckable(True)
            if idx == 0:
                btn.setChecked(True)
            btn.clicked.connect(lambda _, i=idx: self.stack.setCurrentIndex(i))
            self.nav_group.addButton(btn, idx)
            sb_layout.addWidget(btn)

        sb_layout.addStretch(1)

        # Streaming & Theme Sidebar Controls
        self.udp_btn = QPushButton("Start UDP Stream (:12060)")
        self.udp_btn.setCheckable(True)
        self.udp_btn.toggled.connect(self._toggle_udp_stream)
        sb_layout.addWidget(self.udp_btn)

        self.mode_btn = QPushButton("Switch to Light Mode" if self.theme.is_dark else "Switch to Dark Mode")
        self.mode_btn.clicked.connect(self._toggle_dark_light)
        sb_layout.addWidget(self.mode_btn)

        self.colors_btn = QPushButton("Customize Theme Colors")
        self.colors_btn.clicked.connect(self._open_theme_customizer)
        sb_layout.addWidget(self.colors_btn)

        outer.addWidget(self.sidebar)

        # Main Workspace Right Column
        right_col = QWidget()
        right_layout = QVBoxLayout(right_col)
        right_layout.setContentsMargins(0, 0, 0, 0)
        right_layout.setSpacing(0)

        # Top Toolbar (Athena Controls)
        self.top_bar = QFrame()
        self.top_bar.setObjectName("TopBar")
        tb = QHBoxLayout(self.top_bar)
        tb.setContentsMargins(12, 8, 12, 8)
        tb.setSpacing(6)

        self.logger_combo = QComboBox()
        self.logger_combo.addItem("N1MM+ (.s3db)", "n1mm")
        self.logger_combo.addItem("DXLog (.dxn)", "dxlog")
        self.logger_combo.addItem("Win-Test (.adi/.log/.csv)", "wintest")
        self.logger_combo.currentIndexChanged.connect(self._on_logger_source_changed)
        tb.addWidget(self.logger_combo)

        self.open_db_btn = QPushButton("Open .s3db")
        self.open_db_btn.clicked.connect(self._browse_primary_db)
        tb.addWidget(self.open_db_btn)

        refresh_btn = QPushButton("Refresh")
        refresh_btn.clicked.connect(self._refresh_data)
        tb.addWidget(refresh_btn)

        self.contest_combo = QComboBox()
        self.contest_combo.setMinimumWidth(185)
        self.contest_combo.currentIndexChanged.connect(self._on_contest_changed)
        tb.addWidget(self.contest_combo)

        tb.addWidget(QLabel("vs"))
        self.comp_combo = QComboBox()
        self.comp_combo.setMinimumWidth(175)
        self.comp_combo.currentIndexChanged.connect(self._on_comp_changed)
        tb.addWidget(self.comp_combo)

        open_comp_btn = QPushButton("Older .s3db")
        open_comp_btn.clicked.connect(self._browse_comp_db)
        tb.addWidget(open_comp_btn)

        self.interval_combo = QComboBox()
        self.interval_combo.addItems(["2 min", "5 min"])
        self.interval_combo.currentTextChanged.connect(self._on_interval_changed)
        tb.addWidget(self.interval_combo)

        self.op_cb = QCheckBox("Op data")
        self.op_cb.toggled.connect(self._on_op_toggled)
        tb.addWidget(self.op_cb)

        self.metric_combo = QComboBox()
        self.metric_combo.addItems(["QSOs", "Points", "Multipliers", "Score"])
        self.metric_combo.currentTextChanged.connect(self._on_metric_changed)
        tb.addWidget(self.metric_combo)

        self.layout_combo = QComboBox()
        self.layout_combo.addItems(["Grid", "Vertical", "Horizontal"])
        self.layout_combo.currentTextChanged.connect(self._on_layout_changed)
        tb.addWidget(self.layout_combo)

        scaling_btn = QPushButton("Scaling")
        scaling_btn.clicked.connect(self._open_scaling_dialog)
        tb.addWidget(scaling_btn)

        goal_btn = QPushButton("Goal")
        goal_btn.clicked.connect(self._open_goal_dialog)
        tb.addWidget(goal_btn)

        stats_btn = QPushButton("Stats")
        stats_btn.clicked.connect(self._show_stats_dialog)
        tb.addWidget(stats_btn)

        all_bands_btn = QPushButton("All Bands")
        all_bands_btn.clicked.connect(self._select_all_bands)
        tb.addWidget(all_bands_btn)

        self.total_btn = QPushButton("Total")
        self.total_btn.setCheckable(True)
        self.total_btn.setChecked(self.show_total)
        self.total_btn.toggled.connect(self._toggle_total_panel)
        tb.addWidget(self.total_btn)

        self.band_buttons: Dict[str, QPushButton] = {}
        for b in BAND_ORDER:
            bb = QPushButton(b.replace(".", ","))
            bb.setCheckable(True)
            bb.setChecked(b in self.selected_bands)
            bb.toggled.connect(lambda checked, band=b: self._toggle_band(band, checked))
            tb.addWidget(bb)
            self.band_buttons[b] = bb

        right_layout.addWidget(self.top_bar)

        # Stacked View Area
        self.stack = QStackedWidget()
        right_layout.addWidget(self.stack, 1)

        # View 0: Band Grid
        self.grid_scroll = QScrollArea()
        self.grid_scroll.setWidgetResizable(True)
        self.grid_scroll.setFrameShape(QFrame.NoFrame)
        self.grid_container = QWidget()
        self.grid_layout = QGridLayout(self.grid_container)
        self.grid_layout.setContentsMargins(12, 12, 12, 12)
        self.grid_layout.setSpacing(10)
        self.grid_scroll.setWidget(self.grid_container)
        self.stack.addWidget(self.grid_scroll)

        # View 1: Contest Comparison
        self.comp_page = self._build_comparison_page()
        self.stack.addWidget(self.comp_page)

        # View 2: Operator Analytics
        self.op_page = self._build_operator_page()
        self.stack.addWidget(self.op_page)

        # View 3: Rate & Goal Pace
        self.rate_page = self._build_rate_page()
        self.stack.addWidget(self.rate_page)

        # View 4: Live QSO Stream
        self.stream_page = self._build_stream_page()
        self.stack.addWidget(self.stream_page)

        # Bottom Status / Countdown Bar (Athena Style)
        self.bottom_bar = QFrame()
        self.bottom_bar.setObjectName("BottomBar")
        bb_layout = QHBoxLayout(self.bottom_bar)
        bb_layout.setContentsMargins(12, 6, 12, 6)
        bb_layout.setSpacing(10)

        bb_layout.addWidget(QLabel("Next update:"))
        self.countdown_bar = QProgressBar()
        self.countdown_bar.setFixedWidth(180)
        self.countdown_bar.setRange(0, self.refresh_interval_sec)
        self.countdown_bar.setValue(self.seconds_remaining)
        self.countdown_bar.setFormat("%v s")
        bb_layout.addWidget(self.countdown_bar)

        update_now_btn = QPushButton("Update now!")
        update_now_btn.setObjectName("PrimaryBtn")
        update_now_btn.clicked.connect(self._refresh_data)
        bb_layout.addWidget(update_now_btn)

        self.db_status_lbl = QLabel("No database loaded")
        self.db_status_lbl.setStyleSheet("font-size: 11px; opacity: 0.85;")
        bb_layout.addWidget(self.db_status_lbl, 1)

        self.udp_status_lbl = QLabel("UDP: Standby")
        self.udp_status_lbl.setStyleSheet("font-size: 11px; font-weight: 600;")
        bb_layout.addWidget(self.udp_status_lbl)

        right_layout.addWidget(self.bottom_bar)
        outer.addWidget(right_col, 1)

    def _build_comparison_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(12)

        self.comp_summary_lbl = QLabel("Select an ongoing contest and an older contest to compare results.")
        self.comp_summary_lbl.setFont(QFont("Segoe UI", 12, QFont.Bold))
        layout.addWidget(self.comp_summary_lbl)

        self.comp_chart = AthenaChartCard()
        layout.addWidget(self.comp_chart, 2)

        self.comp_table = QTableWidget(0, 6)
        self.comp_table.setHorizontalHeaderLabels(
            ["Band", "Current Contest", "Older Contest", "Delta", "Change %", "Peak Hourly Rate"]
        )
        self.comp_table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        self.comp_table.setAlternatingRowColors(True)
        layout.addWidget(self.comp_table, 1)
        return page

    def _build_operator_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(12)

        lbl = QLabel("Operator Breakdown & Run Efficiency")
        lbl.setFont(QFont("Segoe UI", 12, QFont.Bold))
        layout.addWidget(lbl)

        self.op_table = QTableWidget(0, 6)
        self.op_table.setHorizontalHeaderLabels(
            ["Operator", "QSOs", "Share %", "Points", "Multipliers", "Top Band"]
        )
        self.op_table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        self.op_table.setAlternatingRowColors(True)
        layout.addWidget(self.op_table, 1)
        return page

    def _build_rate_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(12)

        self.rate_summary_lbl = QLabel("Rate & Goal Pace Analytics")
        self.rate_summary_lbl.setFont(QFont("Segoe UI", 12, QFont.Bold))
        layout.addWidget(self.rate_summary_lbl)

        self.rate_chart = AthenaChartCard()
        layout.addWidget(self.rate_chart, 1)
        return page

    def _build_stream_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(10)

        lbl = QLabel("Live N1MM+ QSO Feed (UDP Port 12060 + SQLite Poll)")
        lbl.setFont(QFont("Segoe UI", 12, QFont.Bold))
        layout.addWidget(lbl)

        self.stream_table = QTableWidget(0, 7)
        self.stream_table.setHorizontalHeaderLabels(
            ["UTC Timestamp", "Callsign", "Band", "Mode", "Points", "Mult", "Operator"]
        )
        self.stream_table.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        self.stream_table.setAlternatingRowColors(True)
        layout.addWidget(self.stream_table, 1)
        return page

    def _apply_theme(self) -> None:
        self.setStyleSheet(build_stylesheet(self.theme))
        self.mode_btn.setText("Switch to Light Mode" if self.theme.is_dark else "Switch to Dark Mode")
        save_theme_config(self.theme)
        self._render_all_views()

    def _toggle_dark_light(self) -> None:
        self.theme.mode = "light" if self.theme.is_dark else "dark"
        if self.theme.is_dark:
            self.theme.hourly_bar = "#1d4ed8"
            self.theme.hourly_bar_border = "#93c5fd"
            self.theme.accumulated_line = "#f87171"
            self.theme.comparison_line = "#2dd4bf"
        else:
            self.theme.hourly_bar = "#bae6fd"
            self.theme.hourly_bar_border = "#0284c7"
            self.theme.accumulated_line = "#dc2626"
            self.theme.comparison_line = "#0f766e"
        self._apply_theme()

    def _open_theme_customizer(self) -> None:
        dlg = ThemeCustomizerDialog(self.theme, self)
        if dlg.exec_():
            self.theme = dlg.get_theme()
            self._apply_theme()

    def _on_logger_source_changed(self, idx: int) -> None:
        fmt = self.logger_combo.itemData(idx)
        if fmt not in ("n1mm", "dxlog", "wintest"):
            return
        self.active_logger = fmt
        btn_labels = {
            "n1mm": "Open .s3db",
            "dxlog": "Open .dxn",
            "wintest": "Open Win-Test",
        }
        self.open_db_btn.setText(btn_labels[fmt])
        target_db = self.db_paths.get(fmt)
        if target_db and os.path.exists(target_db):
            self._load_primary_db(target_db, force_format=fmt)
        else:
            self.primary_contests = []
            self.contest_combo.clear()
            self.current_dataset = None
            self.db_status_lbl.setText(f"No {fmt.upper()} database/log loaded")
            self._render_all_views()

    def _browse_primary_db(self) -> None:
        if self.active_logger == "dxlog":
            filt = "DXLog Database (*.dxn *.db *.sqlite);;N1MM+ (*.s3db);;Win-Test (*.adi *.adif *.log *.cbr *.csv *.txt);;All Files (*)"
        elif self.active_logger == "wintest":
            filt = "Win-Test Exports (*.adi *.adif *.log *.cbr *.csv *.txt);;N1MM+ (*.s3db);;DXLog (*.dxn);;All Files (*)"
        else:
            filt = "N1MM+ Database (*.s3db *.db);;DXLog (*.dxn);;Win-Test (*.adi *.adif *.log *.cbr *.csv *.txt);;All Files (*)"
        path, _ = QFileDialog.getOpenFileName(
            self, "Open Contest Database or Log (N1MM+ / DXLog / Win-Test)", "", filt
        )
        if path:
            try:
                detected = detect_db_format(path)
                if detected != self.active_logger:
                    self.active_logger = detected
                    self.logger_combo.blockSignals(True)
                    idx_map = {"n1mm": 0, "dxlog": 1, "wintest": 2}
                    self.logger_combo.setCurrentIndex(idx_map[detected])
                    self.logger_combo.blockSignals(False)
                    self.open_db_btn.setText(
                        "Open .dxn" if detected == "dxlog" else ("Open Win-Test" if detected == "wintest" else "Open .s3db")
                    )
                self.db_paths[detected] = path
                self._load_primary_db(path, force_format=detected)
            except Exception as exc:
                QMessageBox.warning(self, "Unable to Open Contest Log", str(exc))

    def _browse_comp_db(self) -> None:
        path, _ = QFileDialog.getOpenFileName(
            self,
            "Open Older Comparison Database / Log",
            "",
            "Contest Logs & Databases (*.s3db *.dxn *.adi *.adif *.log *.cbr *.csv *.txt *.db *.sqlite);;All Files (*)",
        )
        if path:
            try:
                self._load_comp_db(path)
            except Exception as exc:
                QMessageBox.warning(self, "Unable to Open Comparison Log", str(exc))

    def _load_primary_db(self, db_path: str, force_format: Optional[LoggerFormat] = None) -> None:
        fmt = force_format or detect_db_format(db_path)
        self.primary_db_path = db_path
        self.db_paths[fmt] = db_path
        self.primary_contests = list_contests_in_db(db_path, preferred_format=fmt)
        self.contest_combo.blockSignals(True)
        self.contest_combo.clear()
        for c in self.primary_contests:
            self.contest_combo.addItem(c.label)
        self.contest_combo.blockSignals(False)

        if not self.comp_contests:
            self._load_comp_db(db_path, auto_pick_older=True)

        if self.primary_contests:
            self.contest_combo.setCurrentIndex(0)
            self._on_contest_changed(0)
        self.db_status_lbl.setText(f"[{fmt.upper()}] {db_path}")

    def _load_comp_db(self, db_path: str, auto_pick_older: bool = False) -> None:
        self.comp_db_path = db_path
        fmt = detect_db_format(db_path)
        self.comp_contests = list_contests_in_db(db_path, preferred_format=fmt)
        self.comp_combo.blockSignals(True)
        self.comp_combo.clear()
        self.comp_combo.addItem("None (No comparison)")
        for c in self.comp_contests:
            self.comp_combo.addItem(c.label)
        self.comp_combo.blockSignals(False)

        if auto_pick_older and len(self.comp_contests) > 1:
            self.comp_combo.setCurrentIndex(2)
            self._on_comp_changed(2)
        elif not auto_pick_older and self.comp_contests:
            self.comp_combo.setCurrentIndex(1)
            self._on_comp_changed(1)

    def _on_contest_changed(self, idx: int) -> None:
        if 0 <= idx < len(self.primary_contests):
            self.current_dataset = load_contest_dataset(self.primary_contests[idx])
            self._render_all_views()

    def _on_comp_changed(self, idx: int) -> None:
        if idx <= 0 or idx - 1 >= len(self.comp_contests):
            self.comp_dataset = None
        else:
            self.comp_dataset = load_contest_dataset(self.comp_contests[idx - 1])
        self._render_all_views()

    def _on_interval_changed(self, text: str) -> None:
        self.refresh_interval_sec = 300 if "5" in text else 120
        self.seconds_remaining = self.refresh_interval_sec
        self.countdown_bar.setRange(0, self.refresh_interval_sec)
        self.countdown_bar.setValue(self.seconds_remaining)

    def _on_countdown_tick(self) -> None:
        self.seconds_remaining -= 1
        if self.seconds_remaining <= 0:
            self._refresh_data()
        else:
            self.countdown_bar.setValue(self.seconds_remaining)

    def _refresh_data(self) -> None:
        self.seconds_remaining = self.refresh_interval_sec
        self.countdown_bar.setValue(self.seconds_remaining)
        idx = self.contest_combo.currentIndex()
        if 0 <= idx < len(self.primary_contests):
            self.current_dataset = load_contest_dataset(self.primary_contests[idx])
            self._render_all_views()

    def _on_op_toggled(self, checked: bool) -> None:
        self.show_op_data = checked
        if checked:
            self.stack.setCurrentIndex(2)
            self.nav_group.button(2).setChecked(True)

    def _on_metric_changed(self, metric: str) -> None:
        self.metric = metric
        self._render_all_views()

    def _on_layout_changed(self, layout_mode: str) -> None:
        self.layout_mode = layout_mode
        self._render_band_grid()

    def _toggle_band(self, band: str, checked: bool) -> None:
        if checked:
            self.selected_bands.add(band)
        else:
            self.selected_bands.discard(band)
        self._render_band_grid()

    def _select_all_bands(self) -> None:
        self.selected_bands = set(BAND_ORDER)
        for b, btn in self.band_buttons.items():
            btn.blockSignals(True)
            btn.setChecked(True)
            btn.blockSignals(False)
        self.show_total = True
        self.total_btn.setChecked(True)
        self._render_band_grid()

    def _toggle_total_panel(self, checked: bool) -> None:
        self.show_total = checked
        self._render_band_grid()

    def _open_scaling_dialog(self) -> None:
        dlg = ScalingDialog(self.scaling, self)
        if dlg.exec_():
            self.scaling = dlg.get_config()
            self._render_all_views()

    def _open_goal_dialog(self) -> None:
        dlg = GoalDialog(self.goal_target, self.metric, self)
        if dlg.exec_():
            self.goal_target = dlg.get_goal()
            self._render_all_views()

    def _show_stats_dialog(self) -> None:
        if not self.current_dataset:
            return
        ds = self.current_dataset
        msg = (
            f"Contest: {ds.meta.label}\n"
            f"Total QSOs: {ds.total_metric('QSOs'):,}\n"
            f"Total Points: {ds.total_metric('Points'):,}\n"
            f"Multipliers: {ds.total_metric('Multipliers'):,}\n"
            f"Estimated Score: {ds.total_metric('Score'):,}\n"
            f"Active Bands: {', '.join(ds.bands)}"
        )
        QMessageBox.information(self, "Contest Statistics", msg)

    def _toggle_udp_stream(self, enabled: bool) -> None:
        if enabled:
            self.udp_btn.setText("Stop UDP Stream (:12060)")
            self.udp_listener.start()
        else:
            self.udp_btn.setText("Start UDP Stream (:12060)")
            self.udp_listener.stop()

    def _on_udp_status(self, msg: str) -> None:
        self.udp_status_lbl.setText(msg)

    def _on_udp_qso(self, qso: QsoRecord) -> None:
        if not self.current_dataset:
            return
        qsos = list(self.current_dataset.qsos) + [qso]
        self.current_dataset = build_hourly_series(qsos, self.current_dataset.meta)
        self._render_all_views()

    def _render_all_views(self) -> None:
        self._render_band_grid()
        self._render_comparison_view()
        self._render_operator_view()
        self._render_rate_view()
        self._render_stream_view()

    def _render_band_grid(self) -> None:
        while self.grid_layout.count():
            item = self.grid_layout.takeAt(0)
            if item.widget():
                item.widget().deleteLater()

        if not self.current_dataset:
            empty = QLabel("Open an N1MM+ .s3db database to view contest charts.")
            empty.setAlignment(Qt.AlignCenter)
            self.grid_layout.addWidget(empty, 0, 0)
            return

        ds = self.current_dataset
        comp_label = self.comp_dataset.meta.label if self.comp_dataset else ""

        cards_to_build = []
        ordered_selected = [b for b in reversed(BAND_ORDER) if b in self.selected_bands]
        for b in ordered_selected:
            buckets = ds.hourly_by_band.get(b, [])
            comp_b = self.comp_dataset.hourly_by_band.get(b, []) if self.comp_dataset else []
            subtitle = f"{ds.meta.label}, Band: {b.replace('.', ',')}"
            title = f"{ds.meta.label}   {b.replace('.', ',')} MHz : {self.metric}"
            cards_to_build.append((subtitle, title, False, buckets, comp_b))

        if self.show_total:
            comp_t = self.comp_dataset.hourly_total if self.comp_dataset else []
            subtitle = f"{ds.meta.label}, Total of all bands"
            title = f"{ds.meta.label}   ALL BANDS TOTAL"
            cards_to_build.append((subtitle, title, True, ds.hourly_total, comp_t))

        cols = 3 if self.layout_mode == "Grid" else (1 if self.layout_mode == "Vertical" else max(1, len(cards_to_build)))
        for idx, (sub, title, is_tot, buckets, comp_b) in enumerate(cards_to_build):
            card = AthenaChartCard()
            card.update_chart(
                subtitle=sub,
                title=title,
                metric=self.metric,
                is_total=is_tot,
                buckets=buckets,
                comp_buckets=comp_b,
                comp_label=comp_label,
                goal_target=self.goal_target,
                theme=self.theme,
                scaling=self.scaling,
                global_start=ds.start_dt,
                global_end=ds.end_dt,
            )
            r, c = divmod(idx, cols)
            self.grid_layout.addWidget(card, r, c)

    def _render_comparison_view(self) -> None:
        if not self.current_dataset:
            return
        ds = self.current_dataset
        comp = self.comp_dataset
        comp_label = comp.meta.label if comp else "No older contest selected"
        cur_tot = ds.total_metric(self.metric)
        old_tot = comp.total_metric(self.metric) if comp else 0
        diff = cur_tot - old_tot
        pct = (diff / old_tot * 100.0) if old_tot else 0.0
        self.comp_summary_lbl.setText(
            f"{ds.meta.label} ({cur_tot:,} {self.metric}) vs {comp_label} ({old_tot:,})   |   Delta: {diff:+,} ({pct:+.1f}%)"
        )

        self.comp_chart.update_chart(
            subtitle="All Bands Accumulated Comparison (Elapsed Contest Hours)",
            title=f"{ds.meta.label} vs {comp_label} — {self.metric}",
            metric=self.metric,
            is_total=True,
            buckets=ds.hourly_total,
            comp_buckets=comp.hourly_total if comp else [],
            comp_label=comp_label,
            goal_target=self.goal_target,
            theme=self.theme,
            scaling=self.scaling,
            global_start=ds.start_dt,
            global_end=ds.end_dt,
        )

        rows = list(BAND_ORDER) + ["ALL"]
        self.comp_table.setRowCount(len(rows))
        for r, b in enumerate(rows):
            cur_v = ds.total_metric(self.metric, b)
            old_v = comp.total_metric(self.metric, b) if comp else 0
            d = cur_v - old_v
            p = f"{(d / old_v * 100.0):+.1f}%" if old_v else "—"
            series = ds.hourly_total if b == "ALL" else ds.hourly_by_band.get(b, [])
            peak = max((bk.qsos for bk in series), default=0)
            band_lbl = "ALL BANDS" if b == "ALL" else f"{b.replace('.', ',')} MHz"
            vals = [band_lbl, f"{cur_v:,}", f"{old_v:,}", f"{d:+,}", p, f"{peak}/hr"]
            for c, val in enumerate(vals):
                item = QTableWidgetItem(val)
                item.setTextAlignment(Qt.AlignRight | Qt.AlignVCenter if c > 0 else Qt.AlignLeft | Qt.AlignVCenter)
                self.comp_table.setItem(r, c, item)

    def _render_operator_view(self) -> None:
        if not self.current_dataset:
            return
        ds = self.current_dataset
        stats: Dict[str, dict] = defaultdict(lambda: {"qsos": 0, "points": 0, "mults": 0, "bands": defaultdict(int)})
        for q in ds.qsos:
            s = stats[q.operator]
            s["qsos"] += 1
            s["points"] += q.points
            s["mults"] += q.mults
            s["bands"][q.band] += 1

        total_qsos = max(1, len(ds.qsos))
        sorted_ops = sorted(stats.items(), key=lambda kv: kv[1]["qsos"], reverse=True)
        self.op_table.setRowCount(len(sorted_ops))
        for r, (op, s) in enumerate(sorted_ops):
            top_band = max(s["bands"].items(), key=lambda x: x[1])[0] if s["bands"] else "—"
            vals = [
                op,
                f"{s['qsos']:,}",
                f"{s['qsos'] / total_qsos * 100:.1f}%",
                f"{s['points']:,}",
                f"{s['mults']:,}",
                f"{top_band} MHz",
            ]
            for c, val in enumerate(vals):
                item = QTableWidgetItem(val)
                item.setTextAlignment(Qt.AlignRight | Qt.AlignVCenter if c in (1, 2, 3, 4) else Qt.AlignLeft | Qt.AlignVCenter)
                self.op_table.setItem(r, c, item)

    def _render_rate_view(self) -> None:
        if not self.current_dataset:
            return
        ds = self.current_dataset
        last_hr = ds.hourly_total[-1].qsos if ds.hourly_total else 0
        avg_hr = len(ds.qsos) / max(1, len(ds.hourly_total))
        self.rate_summary_lbl.setText(
            f"Last Hour: {last_hr} QSOs/hr   |   Contest Avg: {avg_hr:.1f} QSOs/hr   |   Goal Target: {self.goal_target:,} {self.metric}"
        )
        self.rate_chart.update_chart(
            subtitle="Total Rate & Goal Pace Trajectory",
            title=f"{ds.meta.label} — Rate & Goal Pace ({self.metric})",
            metric=self.metric,
            is_total=True,
            buckets=ds.hourly_total,
            comp_buckets=self.comp_dataset.hourly_total if self.comp_dataset else [],
            comp_label=self.comp_dataset.meta.label if self.comp_dataset else "",
            goal_target=self.goal_target,
            theme=self.theme,
            scaling=self.scaling,
            global_start=ds.start_dt,
            global_end=ds.end_dt,
        )

    def _render_stream_view(self) -> None:
        if not self.current_dataset:
            return
        recent = list(reversed(self.current_dataset.qsos[-150:]))
        self.stream_table.setRowCount(len(recent))
        for r, q in enumerate(recent):
            vals = [
                q.ts.strftime("%Y-%m-%d %H:%M:%S"),
                q.call,
                f"{q.band} MHz",
                q.mode,
                str(q.points),
                str(q.mults),
                q.operator,
            ]
            for c, val in enumerate(vals):
                item = QTableWidgetItem(val)
                item.setTextAlignment(Qt.AlignCenter if c in (2, 3, 4, 5) else Qt.AlignLeft | Qt.AlignVCenter)
                self.stream_table.setItem(r, c, item)
