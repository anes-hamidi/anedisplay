from __future__ import annotations

import json
import math
import os
import re
import shutil
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, BinaryIO

from .config import DisplayConfig

MAX_FRAME_BYTES = 450 * 1024  # 450 KB max per live preview JPEG frame
MAX_VIDEO_CLIP_BYTES = 80 * 1024 * 1024  # 80 MB safety cap per motion video clip
MAX_VIDEO_CHUNK_BYTES = 8 * 1024 * 1024  # 8 MB max per WS chunk
MAX_TOTAL_RECORDINGS_BYTES = 2 * 1024 * 1024 * 1024  # 2 GB total safety cap for recordings/
META_FLUSH_INTERVAL_SECONDS = 1.0
EVENT_ID_RE = re.compile(r"^\d{8}_\d{6}(?:_\d+)?$")
FRAME_NAME_RE = re.compile(r"^\d{6}\.jpg$")
VIDEO_EXT_BY_MIME = {
    "video/webm": (".webm", "video/webm"),
    "video/mp4": (".mp4", "video/mp4"),
    "video/quicktime": (".mov", "video/quicktime"),
}

SENSITIVITY_THRESHOLDS = {
    "low": 0.14,     # larger movement required
    "medium": 0.075, # typical walking customer
    "high": 0.035,   # subtle movement
}


def is_valid_jpeg(data: bytes) -> bool:
    return 16 <= len(data) <= MAX_FRAME_BYTES and data.startswith(b"\xff\xd8\xff")


def normalize_video_mime(mime: str) -> tuple[str, str]:
    base = (mime or "").split(";", 1)[0].strip().lower()
    return VIDEO_EXT_BY_MIME.get(base, (".webm", "video/webm"))


def _clamp_score(score: Any) -> float:
    try:
        val = float(score)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(val):
        return 0.0
    return max(0.0, min(1.0, val))


def _is_safe_child(path: Path, base_dir: Path) -> bool:
    try:
        if path.is_symlink():
            return False
        return path.resolve().is_relative_to(base_dir.resolve())
    except OSError:
        return False


@dataclass
class ActiveVideoEvent:
    event_id: str
    folder: Path
    file_path: Path
    file_name: str
    mime: str
    fh: BinaryIO
    started_at: float
    last_motion_at: float
    last_chunk_at: float
    last_meta_at: float = 0.0
    owner_id: int | None = None
    size_bytes: int = 0
    chunk_count: int = 0
    max_score: float = 0.0


class CameraManager:
    """Manages live counter camera preview frames and motion-triggered video clips (.webm / .mp4).

    Streams real video files directly from the phone's MediaRecorder (zero ffmpeg dependency).
    Legacy JPEG sequence clips in recordings/ remain readable and deletable.
    """

    def __init__(self, cfg: DisplayConfig, recordings_dir: Path, clock=time.time) -> None:
        self._cfg = cfg
        self.recordings_dir = recordings_dir
        self._clock = clock
        self.latest_frame: bytes | None = None
        self.latest_frame_at: float = 0.0
        self.latest_motion_score: float = 0.0
        self.motion_active: bool = False
        self.camera_connected: bool = False
        self.camera_error: str = ""
        self.active_video: ActiveVideoEvent | None = None

    def threshold(self) -> float:
        return SENSITIVITY_THRESHOLDS.get(self._cfg.camera_sensitivity, 0.075)

    def status_dict(self) -> dict[str, Any]:
        ev = self.active_video
        return {
            "connected": self.camera_connected,
            "error": self.camera_error,
            "motionActive": self.motion_active,
            "motionScore": round(self.latest_motion_score, 4),
            "recording": ev is not None,
            "activeEventId": ev.event_id if ev else "",
            "activeSizeBytes": ev.size_bytes if ev else 0,
            "eventCount": self.count_events(),
        }

    def set_connected(self, connected: bool, error: str = "") -> None:
        self.camera_connected = connected
        self.camera_error = error
        if not connected:
            self.motion_active = False
            self.finalize_active_event()

    def set_motion(self, score: float, is_motion: bool) -> bool:
        """Update live motion state. Returns True if motion flag changed."""
        now = self._clock()
        self.latest_motion_score = _clamp_score(score)
        was_motion = self.motion_active
        self.motion_active = bool(is_motion)
        if self.active_video is not None:
            if is_motion:
                self.active_video.last_motion_at = now
            self.active_video.max_score = max(self.active_video.max_score, self.latest_motion_score)
        return self.motion_active != was_motion

    def ingest_frame(self, jpeg: bytes) -> bool:
        """Accept a validated JPEG live-preview frame."""
        if not is_valid_jpeg(jpeg):
            return False
        now = self._clock()
        self.latest_frame = jpeg
        self.latest_frame_at = now
        self.camera_connected = True
        self.camera_error = ""
        return True

    def start_video_event(self, mime: str, score: float = 0.0, owner_id: int | None = None) -> str | None:
        """Begin a new motion-triggered video clip file."""
        if not self._cfg.camera_enabled or not self._cfg.camera_record_motion:
            return None
        if self.active_video is not None:
            if owner_id is None or self.active_video.owner_id == owner_id:
                return self.active_video.event_id
            return None

        now = self._clock()
        ext, norm_mime = normalize_video_mime(mime)
        self.recordings_dir.mkdir(parents=True, exist_ok=True)
        base_id = time.strftime("%Y%m%d_%H%M%S", time.localtime(now))
        event_id = base_id
        suffix = 1
        while (self.recordings_dir / event_id).exists():
            suffix += 1
            event_id = f"{base_id}_{suffix}"
        if not EVENT_ID_RE.match(event_id):
            return None
        folder = self.recordings_dir / event_id
        if not _is_safe_child(folder, self.recordings_dir):
            return None
        folder.mkdir(parents=True, exist_ok=True)
        file_name = f"clip{ext}"
        file_path = folder / file_name
        fh = file_path.open("wb")
        ev = ActiveVideoEvent(
            event_id=event_id,
            folder=folder,
            file_path=file_path,
            file_name=file_name,
            mime=norm_mime,
            fh=fh,
            started_at=now,
            last_motion_at=now,
            last_chunk_at=now,
            last_meta_at=now,
            owner_id=owner_id,
            max_score=max(self.latest_motion_score, _clamp_score(score)),
        )
        self.active_video = ev
        self.motion_active = True
        self._write_video_meta(ev, finalized=False)
        return ev.event_id

    def append_video_chunk(self, chunk: bytes, owner_id: int | None = None) -> bool:
        """Append a binary video chunk to the currently active clip."""
        ev = self.active_video
        if ev is None or not chunk:
            return False
        if owner_id is not None and ev.owner_id is not None and ev.owner_id != owner_id:
            return False
        if len(chunk) > MAX_VIDEO_CHUNK_BYTES:
            return False
        if not self._cfg.camera_enabled or not self._cfg.camera_record_motion:
            self.finalize_active_event()
            return False
        if ev.size_bytes + len(chunk) > MAX_VIDEO_CLIP_BYTES:
            self.finalize_active_event()
            return False
        try:
            ev.fh.write(chunk)
            ev.fh.flush()
            now = self._clock()
            ev.size_bytes += len(chunk)
            ev.chunk_count += 1
            ev.last_chunk_at = now
            if now - ev.last_meta_at >= META_FLUSH_INTERVAL_SECONDS:
                ev.last_meta_at = now
                self._write_video_meta(ev, finalized=False)
            return True
        except OSError:
            self.finalize_active_event()
            return False

    def tick(self) -> bool:
        """Safety-close an active video if recording stopped unexpectedly or was disabled."""
        ev = self.active_video
        if ev is None:
            return False
        if not self._cfg.camera_enabled or not self._cfg.camera_record_motion:
            self.motion_active = False
            self.finalize_active_event()
            return True
        now = self._clock()
        # Safety timeout if the phone stops sending chunks for > cooldown + 10s
        timeout = max(12, int(self._cfg.camera_cooldown_seconds) + 10)
        if now - max(ev.last_chunk_at, ev.last_motion_at) >= timeout:
            self.motion_active = False
            self.finalize_active_event()
            return True
        return False

    def _write_video_meta(self, ev: ActiveVideoEvent, finalized: bool) -> None:
        duration = max(0.0, round(ev.last_chunk_at - ev.started_at, 1))
        meta = {
            "id": ev.event_id,
            "kind": "video",
            "file": ev.file_name,
            "mime": ev.mime,
            "startedAt": ev.started_at,
            "endedAt": ev.last_chunk_at if finalized else None,
            "durationSeconds": duration,
            "sizeBytes": ev.size_bytes,
            "chunkCount": ev.chunk_count,
            "maxScore": round(ev.max_score, 4),
            "finalized": finalized,
        }
        tmp = ev.folder / ".meta.tmp"
        dest = ev.folder / "meta.json"
        try:
            tmp.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, dest)
        except OSError:
            if tmp.exists():
                try:
                    tmp.unlink()
                except OSError:
                    pass

    def finalize_active_event(self, owner_id: int | None = None) -> bool:
        ev = self.active_video
        if ev is None:
            return False
        if owner_id is not None and ev.owner_id is not None and ev.owner_id != owner_id:
            return False
        self.active_video = None
        try:
            ev.fh.flush()
            ev.fh.close()
        except OSError:
            pass
        if ev.size_bytes < 64:
            if _is_safe_child(ev.folder, self.recordings_dir):
                shutil.rmtree(ev.folder, ignore_errors=True)
            return True
        self._write_video_meta(ev, finalized=True)
        self.prune_old_events()
        return True

    def count_events(self) -> int:
        if not self.recordings_dir.exists():
            return 0
        count = 0
        for p in self.recordings_dir.iterdir():
            if not p.is_symlink() and p.is_dir() and EVENT_ID_RE.match(p.name):
                count += 1
        return count

    def _find_video_file(self, folder: Path) -> tuple[Path, str] | None:
        for name, mime in (("clip.webm", "video/webm"), ("clip.mp4", "video/mp4"), ("clip.mov", "video/quicktime")):
            fp = folder / name
            if _is_safe_child(fp, folder) and fp.is_file():
                return (fp, mime)
        return None

    def _folder_size_bytes(self, folder: Path) -> int:
        total = 0
        try:
            for item in folder.iterdir():
                if not item.is_symlink() and item.is_file():
                    total += item.stat().st_size
        except OSError:
            pass
        return total

    def list_events(self, limit: int = 80) -> list[dict[str, Any]]:
        if not self.recordings_dir.exists():
            return []
        events: list[dict[str, Any]] = []
        for p in sorted(self.recordings_dir.iterdir(), key=lambda x: x.name, reverse=True):
            if p.is_symlink() or not p.is_dir() or not EVENT_ID_RE.match(p.name):
                continue
            if not _is_safe_child(p, self.recordings_dir):
                continue
            meta_file = p / "meta.json"
            if meta_file.exists() and _is_safe_child(meta_file, p):
                try:
                    meta = json.loads(meta_file.read_text(encoding="utf-8"))
                    if isinstance(meta, dict):
                        meta["id"] = p.name
                        vf = self._find_video_file(p)
                        if vf:
                            meta["kind"] = "video"
                            meta["file"] = vf[0].name
                            meta["mime"] = vf[1]
                        elif "kind" not in meta:
                            meta["kind"] = "frames"
                        events.append(meta)
                        if len(events) >= limit:
                            break
                        continue
                except (OSError, json.JSONDecodeError):
                    pass

            vf = self._find_video_file(p)
            if vf:
                events.append({
                    "id": p.name,
                    "kind": "video",
                    "file": vf[0].name,
                    "mime": vf[1],
                    "startedAt": p.stat().st_mtime,
                    "durationSeconds": 0.0,
                    "sizeBytes": vf[0].stat().st_size,
                    "maxScore": 0.0,
                    "finalized": True,
                })
            else:
                frames = sorted(
                    f.name for f in p.glob("*.jpg")
                    if FRAME_NAME_RE.match(f.name) and not f.is_symlink()
                )
                if frames:
                    events.append({
                        "id": p.name,
                        "kind": "frames",
                        "startedAt": p.stat().st_mtime,
                        "durationSeconds": 0.0,
                        "frameCount": len(frames),
                        "maxScore": 0.0,
                        "finalized": True,
                    })
            if len(events) >= limit:
                break
        return events

    def get_event_detail(self, event_id: str) -> dict[str, Any] | None:
        if not EVENT_ID_RE.match(event_id):
            return None
        folder = self.recordings_dir / event_id
        if not _is_safe_child(folder, self.recordings_dir) or not folder.is_dir():
            return None

        meta: dict[str, Any] = {
            "id": event_id,
            "durationSeconds": 0.0,
            "maxScore": 0.0,
        }
        meta_file = folder / "meta.json"
        if meta_file.exists() and _is_safe_child(meta_file, folder):
            try:
                loaded = json.loads(meta_file.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    meta.update(loaded)
            except (OSError, json.JSONDecodeError):
                pass

        meta["id"] = event_id
        vf = self._find_video_file(folder)
        if vf:
            meta["kind"] = "video"
            meta["file"] = vf[0].name
            meta["mime"] = vf[1]
            meta["sizeBytes"] = vf[0].stat().st_size
            meta["videoUrl"] = f"/api/admin/camera/events/{event_id}/video"
        else:
            frames = sorted(
                f.name for f in folder.glob("*.jpg")
                if FRAME_NAME_RE.match(f.name) and not f.is_symlink()
            )
            meta["kind"] = "frames"
            meta["frameCount"] = len(frames)
            meta["frames"] = frames
        return meta

    def get_video_file(self, event_id: str) -> tuple[Path, str] | None:
        if not EVENT_ID_RE.match(event_id):
            return None
        folder = self.recordings_dir / event_id
        if not _is_safe_child(folder, self.recordings_dir) or not folder.is_dir():
            return None
        return self._find_video_file(folder)

    def get_frame_path(self, event_id: str, frame_name: str) -> Path | None:
        if not EVENT_ID_RE.match(event_id) or not FRAME_NAME_RE.match(frame_name):
            return None
        folder = self.recordings_dir / event_id
        if not _is_safe_child(folder, self.recordings_dir) or not folder.is_dir():
            return None
        path = folder / frame_name
        return path if _is_safe_child(path, folder) and path.is_file() else None

    def delete_event(self, event_id: str) -> bool:
        if not EVENT_ID_RE.match(event_id):
            return False
        if self.active_video and self.active_video.event_id == event_id:
            ev = self.active_video
            self.active_video = None
            try:
                ev.fh.close()
            except OSError:
                pass
        folder = self.recordings_dir / event_id
        if not _is_safe_child(folder, self.recordings_dir) or not folder.is_dir():
            return False
        shutil.rmtree(folder, ignore_errors=True)
        return True

    def delete_all_events(self) -> int:
        if self.active_video is not None:
            ev = self.active_video
            self.active_video = None
            try:
                ev.fh.close()
            except OSError:
                pass
        if not self.recordings_dir.exists():
            return 0
        removed = 0
        for p in list(self.recordings_dir.iterdir()):
            if _is_safe_child(p, self.recordings_dir) and p.is_dir() and EVENT_ID_RE.match(p.name):
                shutil.rmtree(p, ignore_errors=True)
                removed += 1
        return removed

    def prune_old_events(self) -> None:
        if not self.recordings_dir.exists():
            return
        max_clips = max(10, int(self._cfg.camera_max_clips))
        dirs = sorted(
            (
                p for p in self.recordings_dir.iterdir()
                if _is_safe_child(p, self.recordings_dir) and p.is_dir() and EVENT_ID_RE.match(p.name)
            ),
            key=lambda x: x.name,
        )
        while len(dirs) > max_clips:
            oldest = dirs.pop(0)
            if self.active_video and self.active_video.event_id == oldest.name:
                continue
            shutil.rmtree(oldest, ignore_errors=True)

        total_bytes = sum(self._folder_size_bytes(d) for d in dirs)
        for d in list(dirs):
            if total_bytes <= MAX_TOTAL_RECORDINGS_BYTES:
                break
            if self.active_video and self.active_video.event_id == d.name:
                continue
            sz = self._folder_size_bytes(d)
            shutil.rmtree(d, ignore_errors=True)
            total_bytes -= sz
