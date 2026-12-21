# Copyright (c) 2026 LabDojo (https://labdojo.github.io/)
# PolyForm Noncommercial 1.0.0 https://polyformproject.org/licenses/noncommercial/1.0.0
# Pinned source, methods inspect, _require_state, open_tray and close_tray:
# https://github.com/LabDojo/LabDojo/blob/11295fd80ad61cb4b5f39b84a1b80f3fba6132f5/labdojo/simulator/absorbance_reader.py
# BioAgent-World adaptation: isolated, empty UI fixture and a fixed three-call
# bridge. No plate, sample, measurement, transport or physical driver exists.
import json


class AbsorbanceReader:
    official_ops = False
    _plate_loaded = False
    _time_s = 0.0
    _state = "idle"
    _commands = {}
    _tray_open = False

    def __init__(self, name):
        self.id = name

    def inspect(self):
        view = {
            "device_id": self.id,
            "state": self._state,
            "tray_open": self._tray_open,
            "plate_id": self._plate.id if self._plate_loaded else None,
            "time_s": self._time_s,
        }
        if self.official_ops:
            from labdojo.simulator import plate_official_ops as _ops
            view["official_ops"] = _ops.reader_public_state(self._ops)
        return view

    def _require_state(self, command):
        # Commands missing from the asset catalog fall back to idle-only.
        states = self._commands[command]["states"] if command in self._commands else ["idle"]
        if self._state not in states:
            raise ValueError(f"{command} is unavailable while the reader is {self._state}")

    def open_tray(self):
        self._require_state("open_tray")
        self._tray_open = True
        if self.official_ops:
            from labdojo.simulator import plate_official_ops as _ops
            _ops.reader_on_open_tray(self._ops)
        return self.inspect()

    def close_tray(self):
        self._require_state("close_tray")
        self._tray_open = False
        return self.inspect()


def create_reader(name):
    if name not in ("A", "B"):
        raise ValueError("unknown display")
    reader = AbsorbanceReader(name)

    def call(method):
        if method == "inspect":
            result = reader.inspect()
        elif method == "open_tray":
            result = reader.open_tray()
        elif method == "close_tray":
            result = reader.close_tray()
        else:
            raise ValueError("unknown display operation")
        if result["plate_id"] is not None or result["state"] != "idle":
            raise ValueError("empty fixture required")
        return json.dumps(result)
    return call
