from dataclasses import dataclass, asdict
import json
from PyQt5.QtCore import QSettings
from PyQt5.QtGui import QColor


@dataclass
class ThemeConfig:
    mode: str = "dark"  # "dark" or "light"
    accent: str = "#3b82f6"
    hourly_bar: str = "#1e40af"
    hourly_bar_border: str = "#60a5fa"
    accumulated_line: str = "#f87171"
    comparison_line: str = "#2dd4bf"
    goal_line: str = "#fbbf24"
    high_contrast: bool = True

    @property
    def is_dark(self) -> bool:
        return self.mode == "dark"

    @property
    def bg_canvas(self) -> str:
        return "#090d16" if self.is_dark else "#f8fafc"

    @property
    def bg_surface(self) -> str:
        return "#111827" if self.is_dark else "#ffffff"

    @property
    def bg_elevated(self) -> str:
        return "#1e293b" if self.is_dark else "#f1f5f9"

    @property
    def border_color(self) -> str:
        if self.high_contrast:
            return "#334155" if self.is_dark else "#94a3b8"
        return "#1f2937" if self.is_dark else "#cbd5e1"

    @property
    def text_primary(self) -> str:
        return "#f8fafc" if self.is_dark else "#0f172a"

    @property
    def text_secondary(self) -> str:
        return "#cbd5e1" if self.is_dark else "#475569"

    @property
    def grid_color(self) -> str:
        return "#1e293b" if self.is_dark else "#e2e8f0"

    @property
    def left_axis_color(self) -> str:
        return "#60a5fa" if self.is_dark else "#1d4ed8"

    @property
    def right_axis_color(self) -> str:
        return self.accumulated_line


THEME_PRESETS = {
    "Athena Classic Light": ThemeConfig(
        mode="light",
        accent="#2563eb",
        hourly_bar="#bae6fd",
        hourly_bar_border="#0284c7",
        accumulated_line="#dc2626",
        comparison_line="#0f766e",
        goal_line="#d97706",
        high_contrast=True,
    ),
    "High-Contrast Night": ThemeConfig(
        mode="dark",
        accent="#3b82f6",
        hourly_bar="#1d4ed8",
        hourly_bar_border="#93c5fd",
        accumulated_line="#f87171",
        comparison_line="#2dd4bf",
        goal_line="#fbbf24",
        high_contrast=True,
    ),
    "Amber DX Scope": ThemeConfig(
        mode="dark",
        accent="#f59e0b",
        hourly_bar="#78350f",
        hourly_bar_border="#fbbf24",
        accumulated_line="#38bdf8",
        comparison_line="#a3e635",
        goal_line="#f43f5e",
        high_contrast=True,
    ),
    "Crisp Paper Print": ThemeConfig(
        mode="light",
        accent="#0f172a",
        hourly_bar="#cbd5e1",
        hourly_bar_border="#334155",
        accumulated_line="#b91c1c",
        comparison_line="#0369a1",
        goal_line="#b45309",
        high_contrast=True,
    ),
}


def load_theme_config() -> ThemeConfig:
    settings = QSettings("AthenaN1MM", "ContestAnalytics")
    raw = settings.value("theme_config")
    if raw:
        try:
            data = json.loads(raw)
            return ThemeConfig(**data)
        except Exception:
            pass
    return ThemeConfig()


def save_theme_config(cfg: ThemeConfig) -> None:
    settings = QSettings("AthenaN1MM", "ContestAnalytics")
    settings.setValue("theme_config", json.dumps(asdict(cfg)))


def build_stylesheet(cfg: ThemeConfig) -> str:
    return f"""
    QMainWindow, QDialog {{
        background-color: {cfg.bg_canvas};
        color: {cfg.text_primary};
        font-family: "Segoe UI", "Plus Jakarta Sans", sans-serif;
    }}
    QWidget {{
        color: {cfg.text_primary};
    }}
    QFrame#Sidebar {{
        background-color: {cfg.bg_surface};
        border-right: 1px solid {cfg.border_color};
    }}
    QFrame#TopBar, QFrame#BottomBar {{
        background-color: {cfg.bg_surface};
        border-bottom: 1px solid {cfg.border_color};
    }}
    QFrame#BottomBar {{
        border-bottom: none;
        border-top: 1px solid {cfg.border_color};
    }}
    QFrame#ChartCard, QFrame#PanelCard {{
        background-color: {cfg.bg_surface};
        border: 1px solid {cfg.border_color};
        border-radius: 6px;
    }}
    QPushButton {{
        background-color: {cfg.bg_elevated};
        color: {cfg.text_primary};
        border: 1px solid {cfg.border_color};
        border-radius: 5px;
        padding: 5px 11px;
        font-weight: 600;
    }}
    QPushButton:hover {{
        border-color: {cfg.accent};
    }}
    QPushButton:checked, QPushButton#PrimaryBtn {{
        background-color: {cfg.accent};
        color: #ffffff;
        border-color: {cfg.accent};
    }}
    QPushButton#NavBtn {{
        text-align: left;
        padding: 9px 12px;
        border: 1px solid transparent;
        background-color: transparent;
        font-weight: 500;
    }}
    QPushButton#NavBtn:hover {{
        background-color: {cfg.bg_elevated};
    }}
    QPushButton#NavBtn:checked {{
        background-color: {cfg.accent};
        color: #ffffff;
        font-weight: 600;
    }}
    QComboBox, QSpinBox, QDateTimeEdit, QLineEdit {{
        background-color: {cfg.bg_elevated};
        color: {cfg.text_primary};
        border: 1px solid {cfg.border_color};
        border-radius: 5px;
        padding: 4px 8px;
    }}
    QComboBox QAbstractItemView {{
        background-color: {cfg.bg_surface};
        color: {cfg.text_primary};
        selection-background-color: {cfg.accent};
    }}
    QTableWidget {{
        background-color: {cfg.bg_surface};
        alternate-background-color: {cfg.bg_elevated};
        gridline-color: {cfg.grid_color};
        border: 1px solid {cfg.border_color};
        color: {cfg.text_primary};
    }}
    QHeaderView::section {{
        background-color: {cfg.bg_elevated};
        color: {cfg.text_primary};
        border: 1px solid {cfg.border_color};
        padding: 5px 8px;
        font-weight: 600;
    }}
    QProgressBar {{
        background-color: {cfg.bg_elevated};
        border: 1px solid {cfg.border_color};
        border-radius: 4px;
        text-align: center;
        color: {cfg.text_primary};
    }}
    QProgressBar::chunk {{
        background-color: {cfg.accent};
        border-radius: 3px;
    }}
    QGroupBox {{
        border: 1px solid {cfg.border_color};
        border-radius: 6px;
        margin-top: 10px;
        padding-top: 12px;
        font-weight: 600;
    }}
    QGroupBox::title {{
        subcontrol-origin: margin;
        left: 10px;
        padding: 0 4px;
    }}
    """


def contrast_text(hex_bg: str) -> str:
    c = QColor(hex_bg)
    luminance = (0.299 * c.red() + 0.587 * c.green() + 0.114 * c.blue()) / 255.0
    return "#0f172a" if luminance > 0.55 else "#ffffff"
