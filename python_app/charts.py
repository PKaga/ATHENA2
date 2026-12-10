from dataclasses import dataclass, field
from datetime import datetime, timedelta
import math
from typing import Dict, List, Optional
from PyQt5.QtCore import Qt, QPointF, QRectF
from PyQt5.QtGui import QColor, QFont, QPainter, QPainterPath, QPen, QPolygonF
from PyQt5.QtWidgets import QFrame, QLabel, QSizePolicy, QToolTip, QVBoxLayout, QWidget

from db_reader import HourlyBucket
from theme import ThemeConfig


@dataclass
class ScalingConfig:
    x_mode: str = "auto_active"  # auto_active | auto_all | round_active | round_all | manual
    manual_start: Optional[datetime] = None
    manual_end: Optional[datetime] = None
    y_mode: str = "auto"  # auto | manual
    show_point_values: bool = False
    manual_limits: Dict[str, int] = field(
        default_factory=lambda: {
            "band_hourly_Score": 10000,
            "band_hourly_QSOs": 200,
            "band_hourly_Multipliers": 20,
            "band_hourly_Points": 500,
            "total_hourly_Score": 500000,
            "total_hourly_QSOs": 200,
            "total_hourly_Multipliers": 100,
            "total_hourly_Points": 1000,
            "band_acc_Score": 50000,
            "band_acc_QSOs": 2000,
            "band_acc_Multipliers": 200,
            "band_acc_Points": 7000,
            "total_acc_Score": 5000000,
            "total_acc_QSOs": 5000,
            "total_acc_Multipliers": 1000,
            "total_acc_Points": 5000,
        }
    )


def _nice_ceil(value: float) -> int:
    if value <= 0:
        return 10
    exp = math.floor(math.log10(value))
    base = 10 ** exp
    frac = value / base
    if frac <= 1.2:
        nice = 1.2
    elif frac <= 1.5:
        nice = 1.5
    elif frac <= 2.0:
        nice = 2.0
    elif frac <= 2.5:
        nice = 2.5
    elif frac <= 3.0:
        nice = 3.0
    elif frac <= 5.0:
        nice = 5.0
    elif frac <= 8.0:
        nice = 8.0
    else:
        nice = 10.0
    return int(math.ceil(nice * base))


class AthenaChartCanvas(QWidget):
    """High-contrast dual-axis Athena chart with hourly bars, accumulated line, comparison line, and goal pace."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMouseTracking(True)
        self.setMinimumHeight(250)
        self.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Expanding)

        self.title = ""
        self.metric = "QSOs"
        self.is_total = False
        self.buckets: List[HourlyBucket] = []
        self.comp_buckets: List[HourlyBucket] = []
        self.comp_label: str = ""
        self.goal_target: int = 0
        self.theme: ThemeConfig = ThemeConfig()
        self.scaling: ScalingConfig = ScalingConfig()
        self.global_start: Optional[datetime] = None
        self.global_end: Optional[datetime] = None
        self._hover_idx: Optional[int] = None

    def set_data(
        self,
        title: str,
        metric: str,
        is_total: bool,
        buckets: List[HourlyBucket],
        comp_buckets: List[HourlyBucket],
        comp_label: str,
        goal_target: int,
        theme: ThemeConfig,
        scaling: ScalingConfig,
        global_start: Optional[datetime],
        global_end: Optional[datetime],
    ) -> None:
        self.title = title
        self.metric = metric
        self.is_total = is_total
        self.buckets = buckets
        self.comp_buckets = comp_buckets
        self.comp_label = comp_label
        self.goal_target = goal_target
        self.theme = theme
        self.scaling = scaling
        self.global_start = global_start
        self.global_end = global_end
        self.update()

    def _val_hourly(self, b: HourlyBucket) -> int:
        if self.metric == "QSOs":
            return b.qsos
        if self.metric == "Points":
            return b.points
        if self.metric == "Multipliers":
            return b.mults
        return b.score

    def _val_acc(self, b: HourlyBucket) -> int:
        if self.metric == "QSOs":
            return b.acc_qsos
        if self.metric == "Points":
            return b.acc_points
        if self.metric == "Multipliers":
            return b.acc_mults
        return b.acc_score

    def _visible_buckets(self) -> List[HourlyBucket]:
        if not self.buckets:
            return []
        if self.scaling.x_mode == "manual" and self.scaling.manual_start and self.scaling.manual_end:
            return [
                b
                for b in self.buckets
                if self.scaling.manual_start <= b.hour_dt <= self.scaling.manual_end
            ]
        return self.buckets

    def mouseMoveEvent(self, event) -> None:
        vis = self._visible_buckets()
        if not vis:
            return
        left, right = 64, self.width() - 68
        plot_w = max(1, right - left)
        x = event.x()
        if left <= x <= right:
            idx = int((x - left) / plot_w * len(vis))
            idx = max(0, min(len(vis) - 1, idx))
            self._hover_idx = idx
            b = vis[idx]
            comp_txt = ""
            if idx < len(self.comp_buckets):
                cb = self.comp_buckets[idx]
                comp_txt = f"\n{self.comp_label}: {self._val_acc(cb):,} acc ({self._val_hourly(cb)}/hr)"
            QToolTip.showText(
                event.globalPos(),
                f"{b.hour_dt.strftime('%d-%b %H:%M UTC')}\n"
                f"Hourly {self.metric}: {self._val_hourly(b):,}\n"
                f"Accumulated: {self._val_acc(b):,}"
                f"{comp_txt}",
                self,
            )
            self.update()
        else:
            if self._hover_idx is not None:
                self._hover_idx = None
                self.update()

    def leaveEvent(self, event) -> None:
        self._hover_idx = None
        self.update()

    def paintEvent(self, event) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)

        w, h = self.width(), self.height()
        p.fillRect(0, 0, w, h, QColor(self.theme.bg_surface))

        # Title
        title_font = QFont("Segoe UI", 11, QFont.Bold)
        p.setFont(title_font)
        p.setPen(QColor(self.theme.text_primary))
        p.drawText(QRectF(0, 6, w, 24), Qt.AlignCenter, self.title)

        # Legend row
        leg_font = QFont("Segoe UI", 8)
        p.setFont(leg_font)
        leg_y = 32
        cx = w / 2 - 140
        # Bar legend
        p.fillRect(QRectF(cx, leg_y + 2, 14, 10), QColor(self.theme.hourly_bar))
        p.setPen(QPen(QColor(self.theme.hourly_bar_border), 1))
        p.drawRect(QRectF(cx, leg_y + 2, 14, 10))
        p.setPen(QColor(self.theme.text_secondary))
        p.drawText(QRectF(cx + 18, leg_y, 70, 14), Qt.AlignVCenter, f"{self.metric}/hr")

        # Accumulated line legend
        lx = cx + 88
        p.setPen(QPen(QColor(self.theme.accumulated_line), 2))
        p.drawLine(QPointF(lx, leg_y + 7), QPointF(lx + 18, leg_y + 7))
        p.setPen(QColor(self.theme.text_secondary))
        p.drawText(QRectF(lx + 22, leg_y, 90, 14), Qt.AlignVCenter, "Accumulated")

        if self.comp_buckets:
            clx = lx + 114
            pen = QPen(QColor(self.theme.comparison_line), 2, Qt.DashLine)
            p.setPen(pen)
            p.drawLine(QPointF(clx, leg_y + 7), QPointF(clx + 18, leg_y + 7))
            p.setPen(QColor(self.theme.text_secondary))
            p.drawText(QRectF(clx + 22, leg_y, 110, 14), Qt.AlignVCenter, self.comp_label[:16])

        vis = self._visible_buckets()
        if not vis:
            p.setPen(QColor(self.theme.text_secondary))
            p.drawText(QRectF(0, 0, w, h), Qt.AlignCenter, "No QSOs recorded in window")
            return

        left, top, right, bottom = 64, 54, w - 68, h - 54
        plot_w = max(10, right - left)
        plot_h = max(10, bottom - top)

        # Compute Y scales
        scope_key = "total" if self.is_total else "band"
        if self.scaling.y_mode == "manual":
            max_hourly = max(1, self.scaling.manual_limits.get(f"{scope_key}_hourly_{self.metric}", 100))
            max_acc = max(1, self.scaling.manual_limits.get(f"{scope_key}_acc_{self.metric}", 1000))
        else:
            raw_h = max((self._val_hourly(b) for b in vis), default=10)
            raw_a = max((self._val_acc(b) for b in vis), default=10)
            if self.comp_buckets:
                raw_a = max(raw_a, max((self._val_acc(b) for b in self.comp_buckets), default=0))
            if self.goal_target > 0 and self.is_total:
                raw_a = max(raw_a, self.goal_target)
            max_hourly = _nice_ceil(raw_h * 1.1)
            max_acc = _nice_ceil(raw_a * 1.08)

        # Grid lines
        p.setPen(QPen(QColor(self.theme.grid_color), 1, Qt.DotLine))
        ticks = 5
        axis_font = QFont("Consolas", 8)
        p.setFont(axis_font)
        for i in range(ticks + 1):
            frac = i / ticks
            y = bottom - frac * plot_h
            p.setPen(QPen(QColor(self.theme.grid_color), 1, Qt.DotLine))
            p.drawLine(QPointF(left, y), QPointF(right, y))

            # Left Y ticks
            p.setPen(QColor(self.theme.left_axis_color))
            p.drawText(QRectF(4, y - 8, left - 10, 16), Qt.AlignRight | Qt.AlignVCenter, f"{int(max_hourly * frac):,}")

            # Right Y ticks
            p.setPen(QColor(self.theme.right_axis_color))
            p.drawText(QRectF(right + 6, y - 8, 60, 16), Qt.AlignLeft | Qt.AlignVCenter, f"{int(max_acc * frac):,}")

        # Plot frame
        p.setPen(QPen(QColor(self.theme.border_color), 1))
        p.drawRect(QRectF(left, top, plot_w, plot_h))

        # Axis titles
        p.save()
        p.setFont(QFont("Segoe UI", 8, QFont.Bold))
        p.setPen(QColor(self.theme.left_axis_color))
        p.translate(14, top + plot_h / 2)
        p.rotate(-90)
        p.drawText(QRectF(-80, -8, 160, 16), Qt.AlignCenter, f"{self.metric} per hour")
        p.restore()

        p.save()
        p.setFont(QFont("Segoe UI", 8, QFont.Bold))
        p.setPen(QColor(self.theme.right_axis_color))
        p.translate(w - 12, top + plot_h / 2)
        p.rotate(-90)
        p.drawText(QRectF(-80, -8, 160, 16), Qt.AlignCenter, f"Total {self.metric}")
        p.restore()

        n = len(vis)
        slot_w = plot_w / max(1, n)
        bar_w = max(2.0, slot_w * 0.68)

        # Draw hourly bars
        for i, b in enumerate(vis):
            val = self._val_hourly(b)
            bh = min(plot_h, (val / max_hourly) * plot_h)
            bx = left + i * slot_w + (slot_w - bar_w) / 2
            by = bottom - bh
            p.fillRect(QRectF(bx, by, bar_w, bh), QColor(self.theme.hourly_bar))
            p.setPen(QPen(QColor(self.theme.hourly_bar_border), 1))
            p.drawRect(QRectF(bx, by, bar_w, bh))

            if self.scaling.show_point_values and val > 0 and slot_w >= 14:
                p.setPen(QColor(self.theme.text_secondary))
                p.setFont(QFont("Consolas", 7))
                p.drawText(QRectF(bx - 4, by - 13, bar_w + 8, 12), Qt.AlignCenter, str(val))

        # Draw goal pace line if set for Total view
        if self.goal_target > 0 and self.is_total:
            gy_start = bottom
            gy_end = max(top, bottom - (self.goal_target / max_acc) * plot_h)
            p.setPen(QPen(QColor(self.theme.goal_line), 1.5, Qt.DashDotLine))
            p.drawLine(QPointF(left, gy_start), QPointF(right, gy_end))

        # Draw comparison accumulated line (older contest aligned by elapsed hour)
        if self.comp_buckets:
            comp_path = QPainterPath()
            limit = min(n, len(self.comp_buckets))
            for i in range(limit):
                cval = self._val_acc(self.comp_buckets[i])
                cx_pt = left + (i + 0.5) * slot_w
                cy_pt = max(top, bottom - (cval / max_acc) * plot_h)
                if i == 0:
                    comp_path.moveTo(cx_pt, cy_pt)
                else:
                    comp_path.lineTo(cx_pt, cy_pt)
            p.setPen(QPen(QColor(self.theme.comparison_line), 2, Qt.DashLine))
            p.drawPath(comp_path)

        # Draw current contest accumulated line + diamond markers
        acc_path = QPainterPath()
        pts: List[QPointF] = []
        for i, b in enumerate(vis):
            aval = self._val_acc(b)
            ax_pt = left + (i + 0.5) * slot_w
            ay_pt = max(top, bottom - (aval / max_acc) * plot_h)
            pt = QPointF(ax_pt, ay_pt)
            pts.append(pt)
            if i == 0:
                acc_path.moveTo(pt)
            else:
                acc_path.lineTo(pt)

        p.setPen(QPen(QColor(self.theme.accumulated_line), 2.2))
        p.drawPath(acc_path)

        # Diamond markers
        p.setBrush(QColor(self.theme.bg_surface))
        p.setPen(QPen(QColor(self.theme.accumulated_line), 1.5))
        step_marker = 1 if n <= 26 else 2
        for i, pt in enumerate(pts):
            if i % step_marker == 0 or i == n - 1:
                r = 3.2
                diamond = QPolygonF(
                    [
                        QPointF(pt.x(), pt.y() - r),
                        QPointF(pt.x() + r, pt.y()),
                        QPointF(pt.x(), pt.y() + r),
                        QPointF(pt.x() - r, pt.y()),
                    ]
                )
                p.drawPolygon(diamond)

        # Hover vertical rule
        if self._hover_idx is not None and 0 <= self._hover_idx < len(pts):
            hx = pts[self._hover_idx].x()
            p.setPen(QPen(QColor(self.theme.accent), 1, Qt.DashLine))
            p.drawLine(QPointF(hx, top), QPointF(hx, bottom))

        # X-axis timestamps
        p.setFont(QFont("Consolas", 7))
        p.setPen(QColor(self.theme.text_secondary))
        label_every = max(1, n // 10)
        for i, b in enumerate(vis):
            if i % label_every == 0 or i == n - 1:
                tx = left + (i + 0.5) * slot_w
                lbl = b.hour_dt.strftime("%d-%b %H:%M")
                p.drawText(QRectF(tx - 32, bottom + 6, 64, 16), Qt.AlignCenter, lbl)

        p.setFont(QFont("Segoe UI", 8, QFont.Bold))
        p.setPen(QColor(self.theme.text_primary))
        p.drawText(QRectF(left, h - 20, plot_w, 16), Qt.AlignCenter, "Contest UTC Time")


class AthenaChartCard(QFrame):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setObjectName("ChartCard")
        layout = QVBoxLayout(self)
        layout.setContentsMargins(6, 6, 6, 6)
        layout.setSpacing(2)

        self.header_lbl = QLabel("")
        self.header_lbl.setStyleSheet("font-size: 11px; font-weight: 600; padding: 2px 4px;")
        layout.addWidget(self.header_lbl)

        self.canvas = AthenaChartCanvas(self)
        layout.addWidget(self.canvas, 1)

    def update_chart(self, subtitle: str, **kwargs) -> None:
        self.header_lbl.setText(subtitle)
        self.canvas.set_data(**kwargs)
