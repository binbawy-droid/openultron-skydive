"""Small Windows context helpers for Ultron's Skydive-style voice mode."""

from __future__ import annotations

import ctypes

import psutil


def active_window_context() -> str:
    """Return safe, non-content context about the foreground Windows app.

    The title is useful for choosing the right desktop tool, but this helper
    deliberately does not capture pixels, clipboard contents, or keystrokes.
    Screen content remains behind the existing explicit ``read_screen`` tool.
    """
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return "Active window: unavailable."

        length = user32.GetWindowTextLengthW(hwnd)
        title = ctypes.create_unicode_buffer(max(length + 1, 1))
        user32.GetWindowTextW(hwnd, title, len(title))
        pid = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        try:
            process = psutil.Process(pid.value)
            name = process.name()
        except (psutil.Error, ValueError):
            name = "unknown process"
        return f"Active window: {title.value or '(untitled)'} ({name})."
    except (AttributeError, OSError, TypeError):
        return "Active window: unavailable."


def system_prompt() -> str:
    """Return the operating rules for a Skydive-style computer session."""
    return (
        "Skydive mode is active. You are operating as a voice-controlled Windows "
        "computer assistant. Use desktop tools to inspect the active app before "
        "acting, then carry out the user's request instead of merely describing "
        "steps. Keep the user informed in short spoken sentences. Never claim an "
        "action succeeded until the tool result confirms it. Risky tools already "
        "have confirmation gates; do not bypass or rephrase those gates. The user "
        "can interrupt you at any time, so prefer short action rounds. "
        + active_window_context()
    )
