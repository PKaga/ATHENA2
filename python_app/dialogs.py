from datetime import datetime
from PyQt5.QtCore import Qt, QDateTime
from PyQt5.QtGui import QColor
from PyQt5.QtWidgets import (
    QButtonGroup,
    QCheckBox,
    QColorDialog,
    QComboBox,
    QDateTimeEdit,
    QDialog,
    QDialogButtonBox,
    QFormLayout,
    QGridLayout,
    QGroupBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QRadioButton,
    QSpinBox,
    QVBoxLayout,
)

from charts import ScalingConfig
from theme import THEME_PRESETS, ThemeConfig


class ScalingDialog(QDialog):
    """Athena 'Define window scaling' dialog for X-axis time windows and Y-axis hourly/accumulated limits."""

    def __init__(self, scaling: ScalingConfig, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Define Window Scaling")
        self.setMinimumWidth(520)
        self.scaling = ScalingConfig(
            x_mode=scaling.x_mode,
            manual_start=scaling.manual_start,
            manual_end=scaling.manual_end,
            y_mode=scaling.y_mode,
            show_point_values=scaling.show_point_values,
            manual_limits=dict(scaling.manual_limits),
        )

        root = QVBoxLayout(self)

        # X-axis group
        x_group = QGroupBox("X-axis setting (date / UTC)")
        x_layout = QVBoxLayout(x_group)
        self.x_btn_group = QButtonGroup(self)
        modes = [
            ("auto_active", "Auto time scale, based on active band"),
            ("auto_all", "Auto time scale, based on all bands (widest)"),
            ("round_active", "Rounded to nearest full day, based on active band"),
            ("round_all", "Rounded to nearest full day, based on all bands (widest)"),
            ("manual", "Manual, fixed time period"),
        ]
        self.x_radios = {}
        for key, label in modes:
            rb = QRadioButton(label)
            rb.setChecked(self.scaling.x_mode == key)
            self.x_btn_group.addButton(rb)
            self.x_radios[key] = rb
            x_layout.addWidget(rb)

        dt_row = QFormLayout()
        self.start_edit = QDateTimeEdit(self)
        self.start_edit.setDisplayFormat("yyyy-MM-dd HH:mm")
        self.start_edit.setCalendarPopup(True)
        if self.scaling.manual_start:
            self.start_edit.setDateTime(QDateTime(self.scaling.manual_start))
        else:
            self.start_edit.setDateTime(QDateTime.currentDateTimeUtc().addDays(-2))

        self.end_edit = QDateTimeEdit(self)
        self.end_edit.setDisplayFormat("yyyy-MM-dd HH:mm")
        self.end_edit.setCalendarPopup(True)
        if self.scaling.manual_end:
            self.end_edit.setDateTime(QDateTime(self.scaling.manual_end))
        else:
            self.end_edit.setDateTime(QDateTime.currentDateTimeUtc())

        dt_row.addRow("Start date / time (UTC):", self.start_edit)
        dt_row.addRow("End date / time (UTC):", self.end_edit)
        x_layout.addLayout(dt_row)
        root.addWidget(x_group)

        # Y-axis group
        y_group = QGroupBox("Y-axis setting (Score / QSOs / Multipliers / Points)")
        y_layout = QVBoxLayout(y_group)
        self.y_auto = QRadioButton("Auto")
        self.y_manual = QRadioButton("Manual, fixed max value")
        self.y_auto.setChecked(self.scaling.y_mode == "auto")
        self.y_manual.setChecked(self.scaling.y_mode == "manual")
        y_layout.addWidget(self.y_auto)
        y_layout.addWidget(self.y_manual)

        grid = QGridLayout()
        self.limit_inputs = {}
        fields = [
            ("band_hourly_Score", "Band score hourly", 0, 0),
            ("band_hourly_QSOs", "Band QSO hourly", 1, 0),
            ("band_hourly_Multipliers", "Band mult hourly", 2, 0),
            ("band_hourly_Points", "Band point hourly", 3, 0),
            ("total_hourly_Score", "Total score hourly", 0, 2),
            ("total_hourly_QSOs", "Total QSO hourly", 1, 2),
            ("total_hourly_Multipliers", "Total mult hourly", 2, 2),
            ("total_hourly_Points", "Total point hourly", 3, 2),
            ("band_acc_Score", "Band score acc.", 4, 0),
            ("band_acc_QSOs", "Band QSO acc.", 5, 0),
            ("band_acc_Multipliers", "Band mult acc.", 6, 0),
            ("band_acc_Points", "Band point acc.", 7, 0),
            ("total_acc_Score", "Total score acc.", 4, 2),
            ("total_acc_QSOs", "Total QSO acc.", 5, 2),
            ("total_acc_Multipliers", "Total mult acc.", 6, 2),
            ("total_acc_Points", "Total point acc.", 7, 2),
        ]
        for key, label, r, c in fields:
            grid.addWidget(QLabel(label), r, c)
            le = QLineEdit(str(self.scaling.manual_limits.get(key, 100)))
            grid.addWidget(le, r, c + 1)
            self.limit_inputs[key] = le
        y_layout.addLayout(grid)

        self.show_values_cb = QCheckBox("Show point values above hourly bars")
        self.show_values_cb.setChecked(self.scaling.show_point_values)
        y_layout.addWidget(self.show_values_cb)
        root.addWidget(y_group)

        buttons = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        buttons.accepted.connect(self.accept)
        buttons.rejected.connect(self.reject)
        root.addWidget(buttons)

    def get_config(self) -> ScalingConfig:
        for key, rb in self.x_radios.items():
            if rb.isChecked():
                self.scaling.x_mode = key
                break
        self.scaling.manual_start = self.start_edit.dateTime().toPyDateTime()
        self.scaling.manual_end = self.end_edit.dateTime().toPyDateTime()
        self.scaling.y_mode = "manual" if self.y_manual.isChecked() else "auto"
        self.scaling.show_point_values = self.show_values_cb.isChecked()
        for key, le in self.limit_inputs.items():
            try:
                self.scaling.manual_limits[key] = max(1, int(le.text().strip()))
            except ValueError:
                pass
        return self.scaling


class GoalDialog(QDialog):
    def __init__(self, current_goal: int, metric: str, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Contest Goal Pace")
        self.setMinimumWidth(340)
        layout = QVBoxLayout(self)
        form = QFormLayout()
        self.goal_spin = QSpinBox(self)
        self.goal_spin.setRange(0, 50_000_000)
        self.goal_spin.setSingleStep(100)
        self.goal_spin.setValue(current_goal)
        form.addRow(f"Target {metric} (0 = disabled):", self.goal_spin)
        layout.addLayout(form)

        buttons = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        buttons.accepted.connect(self.accept)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)

    def get_goal(self) -> int:
        return self.goal_spin.value()


class ThemeCustomizerDialog(QDialog):
    """Customize Dark/Light mode and high-contrast chart/accent colors."""

    def __init__(self, theme: ThemeConfig, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Theme & High-Contrast Colors")
        self.setMinimumWidth(420)
        self.theme = ThemeConfig(**theme.__dict__)

        layout = QVBoxLayout(self)

        preset_row = QHBoxLayout()
        preset_row.addWidget(QLabel("Preset:"))
        self.preset_combo = QComboBox()
        self.preset_combo.addItem("Custom")
        for name in THEME_PRESETS:
            self.preset_combo.addItem(name)
        self.preset_combo.currentTextChanged.connect(self._apply_preset)
        preset_row.addWidget(self.preset_combo, 1)
        layout.addLayout(preset_row)

        self.dark_cb = QCheckBox("Dark Mode (High-Contrast Slate)")
        self.dark_cb.setChecked(self.theme.mode == "dark")
        self.dark_cb.toggled.connect(self._on_dark_toggled)
        layout.addWidget(self.dark_cb)

        self.hc_cb = QCheckBox("High-Contrast Borders & Axes")
        self.hc_cb.setChecked(self.theme.high_contrast)
        self.hc_cb.toggled.connect(lambda v: setattr(self.theme, "high_contrast", v))
        layout.addWidget(self.hc_cb)

        form = QFormLayout()
        self.color_buttons = {}
        color_fields = [
            ("accent", "Primary UI Accent"),
            ("hourly_bar", "Hourly Bar Fill"),
            ("hourly_bar_border", "Hourly Bar Border"),
            ("accumulated_line", "Accumulated Line"),
            ("comparison_line", "Older Contest Line"),
            ("goal_line", "Goal Pace Line"),
        ]
        for attr, label in color_fields:
            btn = QPushButton(getattr(self.theme, attr))
            self._style_swatch(btn, getattr(self.theme, attr))
            btn.clicked.connect(lambda _, a=attr, b=btn: self._pick_color(a, b))
            form.addRow(label + ":", btn)
            self.color_buttons[attr] = btn
        layout.addLayout(form)

        buttons = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        buttons.accepted.connect(self.accept)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)

    def _style_swatch(self, btn: QPushButton, hex_col: str) -> None:
        btn.setText(hex_col)
        btn.setStyleSheet(
            f"background-color: {hex_col}; color: {'#000' if QColor(hex_col).lightness() > 140 else '#fff'}; font-weight: 700;"
        )

    def _on_dark_toggled(self, checked: bool) -> None:
        self.theme.mode = "dark" if checked else "light"

    def _apply_preset(self, name: str) -> None:
        if name not in THEME_PRESETS:
            return
        p = THEME_PRESETS[name]
        self.theme = ThemeConfig(**p.__dict__)
        self.dark_cb.setChecked(self.theme.mode == "dark")
        self.hc_cb.setChecked(self.theme.high_contrast)
        for attr, btn in self.color_buttons.items():
            self._style_swatch(btn, getattr(self.theme, attr))

    def _pick_color(self, attr: str, btn: QPushButton) -> None:
        col = QColorDialog.getColor(QColor(getattr(self.theme, attr)), self, f"Pick {attr}")
        if col.isValid():
            hex_val = col.name()
            setattr(self.theme, attr, hex_val)
            self._style_swatch(btn, hex_val)

    def get_theme(self) -> ThemeConfig:
        return self.theme
