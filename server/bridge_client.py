from __future__ import annotations

import asyncio
import json
import logging
import subprocess
import sys
import time
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

from .config import DEFAULT_ROOT

log = logging.getLogger("anedisplay.bridge")

DEFAULT_BRIDGE_EXE = DEFAULT_ROOT / "bridge" / "FieldBridge.exe"
WATCHDOG_INTERVAL_SECONDS = 5.0
WATCHDOG_MAX_PONG_AGE_SECONDS = 15.0
WATCHDOG_MAX_TICK_STALL_MS = 10_000

EventCallback = Callable[[dict[str, Any]], Awaitable[None]]


class BridgeClient:
    """Async JSON-lines subprocess wrapper around the read-only focused-field FieldBridge.exe."""

    def __init__(
        self,
        exe_path: Path = DEFAULT_BRIDGE_EXE,
        on_event: EventCallback | None = None,
    ) -> None:
        self._exe_path = exe_path
        self._on_event = on_event
        self._proc: asyncio.subprocess.Process | None = None
        self._write_lock = asyncio.Lock()
        self._runner_task: asyncio.Task[None] | None = None
        self._stopping = False
        self._connected = False
        self._ready = False
        self._paused = False
        self._last_pong_at = 0.0
        self._last_watch_age_ms = 0

    @property
    def connected(self) -> bool:
        return self._connected and self._ready

    def set_event_handler(self, handler: EventCallback) -> None:
        self._on_event = handler

    async def start(self) -> None:
        if self._runner_task is not None:
            return
        self._stopping = False
        if not self._exe_path.exists():
            log.warning("Bridge executable not found at %s — running without live UIA.", self._exe_path)
            return
        self._runner_task = asyncio.create_task(self._supervise())

    async def stop(self) -> None:
        self._stopping = True
        if self._proc and self._proc.returncode is None:
            await self._send_raw({"cmd": "shutdown"})
            try:
                await asyncio.wait_for(self._proc.wait(), timeout=2.0)
            except TimeoutError:
                self._proc.terminate()
                try:
                    await asyncio.wait_for(self._proc.wait(), timeout=2.0)
                except TimeoutError:
                    self._proc.kill()
        if self._runner_task:
            self._runner_task.cancel()
            try:
                await self._runner_task
            except asyncio.CancelledError:
                pass
            self._runner_task = None
        self._connected = False
        self._ready = False

    async def set_paused(self, paused: bool) -> None:
        self._paused = bool(paused)
        await self._send_raw({"cmd": "set_paused", "paused": self._paused})

    async def reset_sig(self) -> None:
        await self._send_raw({"cmd": "reset_sig"})

    async def _supervise(self) -> None:
        backoff = 0.5
        while not self._stopping:
            try:
                creationflags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
                self._proc = await asyncio.create_subprocess_exec(
                    str(self._exe_path),
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    limit=1024 * 1024,
                    creationflags=creationflags,
                )
                self._connected = True
                self._ready = False
                self._last_pong_at = time.monotonic()
                self._last_watch_age_ms = 0
                backoff = 0.5
                log.info("FieldBridge.exe started (pid=%s)", self._proc.pid)
                await self._send_raw({"cmd": "set_paused", "paused": self._paused})

                stderr_task = asyncio.create_task(self._drain_stderr(self._proc))
                watchdog_task = asyncio.create_task(self._watchdog_loop(self._proc))
                try:
                    await self._read_stdout(self._proc)
                    await self._proc.wait()
                finally:
                    stderr_task.cancel()
                    watchdog_task.cancel()
                    for task in (stderr_task, watchdog_task):
                        try:
                            await task
                        except asyncio.CancelledError:
                            pass
            except asyncio.CancelledError:
                raise
            except (OSError, ValueError, RuntimeError) as exc:
                log.error("Bridge supervisor error: %s", exc)
            finally:
                self._connected = False
                self._ready = False
                self._proc = None

            if not self._stopping:
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 5.0)

    async def _watchdog_loop(self, proc: asyncio.subprocess.Process) -> None:
        try:
            while not self._stopping and proc.returncode is None:
                await asyncio.sleep(WATCHDOG_INTERVAL_SECONDS)
                if proc.returncode is not None:
                    break
                await self._send_raw({"cmd": "ping"})
                age = time.monotonic() - self._last_pong_at
                if age > WATCHDOG_MAX_PONG_AGE_SECONDS or self._last_watch_age_ms > WATCHDOG_MAX_TICK_STALL_MS:
                    log.warning(
                        "FieldBridge unresponsive (pong_age=%.1fs, watch_age=%dms) — restarting.",
                        age,
                        self._last_watch_age_ms,
                    )
                    try:
                        proc.terminate()
                    except OSError:
                        pass
                    await asyncio.sleep(1.0)
                    if proc.returncode is None:
                        try:
                            proc.kill()
                        except OSError:
                            pass
                    break
        except asyncio.CancelledError:
            pass

    async def _drain_stderr(self, proc: asyncio.subprocess.Process) -> None:
        assert proc.stderr is not None
        try:
            while True:
                line = await proc.stderr.readline()
                if not line:
                    break
                log.debug("FieldBridge stderr: %s", line.decode("utf-8", errors="replace").strip())
        except asyncio.CancelledError:
            pass

    async def _read_stdout(self, proc: asyncio.subprocess.Process) -> None:
        assert proc.stdout is not None
        while True:
            raw = await proc.stdout.readline()
            if not raw:
                break
            line = raw.decode("utf-8", errors="replace").strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(msg, dict):
                continue

            mtype = msg.get("type")
            if mtype == "ready":
                self._ready = True
                self._last_pong_at = time.monotonic()
                await self._send_raw({"cmd": "set_paused", "paused": self._paused})
                if self._on_event:
                    await self._on_event(msg)
                continue
            if mtype == "pong":
                self._last_pong_at = time.monotonic()
                try:
                    self._last_watch_age_ms = int(msg.get("watchAgeMs") or 0)
                except (TypeError, ValueError):
                    self._last_watch_age_ms = 0
                continue
            if mtype == "error":
                log.warning("FieldBridge error [%s]: %s", msg.get("code"), msg.get("message"))
                continue

            if self._on_event:
                try:
                    await self._on_event(msg)
                except Exception:
                    log.exception("Error in bridge event handler")

    async def _send_raw(self, payload: dict[str, Any]) -> None:
        data = (json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8")
        async with self._write_lock:
            proc = self._proc
            if not proc or not proc.stdin or proc.returncode is not None:
                return
            try:
                proc.stdin.write(data)
                await proc.stdin.drain()
            except (OSError, RuntimeError):
                log.debug("Failed sending command to FieldBridge.exe (pipe closed)")
