#!/usr/bin/env python3
"""
Voidmetric v6.5 Remote PC Bridge Client (stdlib-only — works in Gemini Tasks, Codex & any Python 3.10+).
Offloads heavy RTX 4060 AI Audio (`Kokoro-82M`, `F5-TTS`, `MOSS-SFX v2.0`, `ACE-Step 1.5 Turbo`)
and native 2K 30fps Remotion GPU rendering to the user's local Voidmetric PC Render Studio via HTTPS tunnel.

Usage:
  export VOIDMETRIC_PC_URL="https://xxxx.trycloudflare.com"
  export VOIDMETRIC_PC_TOKEN="vm_xxxxxxxx"

  python scripts/remote_pc_bridge.py ping
  python scripts/remote_pc_bridge.py audio --engine kokoro --voice am_michael --text "..." --out voice.wav
  python scripts/remote_pc_bridge.py audio --engine moss-sfx --prompt "crystalline shatter" --duration 3.5 --out sfx.wav
  python scripts/remote_pc_bridge.py audio --engine acestep --prompt "dark orchestral anime suspense" --duration 62 --out music.wav
  python scripts/remote_pc_bridge.py render --zip projects/<slug>/out/<slug>_pc_bundle.zip --out-dir projects/<slug>/out
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


def _env_cfg(args: argparse.Namespace) -> tuple[str, str]:
    url = (getattr(args, "url", None) or os.environ.get("VOIDMETRIC_PC_URL") or "").strip().rstrip("/")
    tok = (getattr(args, "token", None) or os.environ.get("VOIDMETRIC_PC_TOKEN") or "").strip()
    if not url:
        raise SystemExit("ERROR: Set VOIDMETRIC_PC_URL (or pass --url).")
    if not tok:
        raise SystemExit("ERROR: Set VOIDMETRIC_PC_TOKEN (or pass --token).")
    return url, tok


def _req_json(url: str, token: str, method: str = "GET", payload: dict[str, Any] | None = None, timeout: int = 60) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Authorization": f"Bearer {token}", "User-Agent": "Voidmetric-Bridge/6.5", "ngrok-skip-browser-warning": "1"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise SystemExit(f"HTTP {e.code} from {url}: {body[:500]}")


def _upload_file(url: str, token: str, filepath: Path, timeout: int = 600) -> dict[str, Any]:
    raw = filepath.read_bytes()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/octet-stream",
        "Content-Length": str(len(raw)),
        "User-Agent": "Voidmetric-Bridge/6.5",
    }
    req = urllib.request.Request(url, data=raw, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise SystemExit(f"HTTP {e.code} uploading {filepath.name}: {body[:500]}")


def _download_file(url: str, token: str, out_path: Path, timeout: int = 600) -> Path:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "User-Agent": "Voidmetric-Bridge/6.5"})
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(out_path, "wb") as fh:
        while True:
            chunk = resp.read(262144)
            if not chunk:
                break
            fh.write(chunk)
    return out_path


def cmd_ping(args: argparse.Namespace) -> int:
    url, tok = _env_cfg(args)
    res = _req_json(f"{url}/api/remote/ping", tok, timeout=20)
    print(json.dumps(res, indent=2))
    return 0


def cmd_audio(args: argparse.Namespace) -> int:
    url, tok = _env_cfg(args)
    out_path = Path(args.out).resolve()
    payload: dict[str, Any] = {
        "engine": args.engine,
        "name": args.name or out_path.stem,
        "text": args.text or "",
        "prompt": args.prompt or "",
        "voice": args.voice,
        "speed": args.speed,
        "duration": args.duration,
        "steps": args.steps,
        "bpm": args.bpm,
        "ref_audio": args.ref_audio or "",
        "ref_text": args.ref_text or "",
    }
    created = _req_json(f"{url}/api/audio/generate", tok, method="POST", payload=payload, timeout=30)
    aid = created["id"]
    print(f"[Remote PC] Queued {args.engine} job '{aid}' on user RTX 4060...", flush=True)
    while True:
        time.sleep(2.5)
        st = _req_json(f"{url}/api/audio/jobs/{aid}", tok, timeout=20)
        status = st.get("status")
        if status == "done":
            wav_rel = st.get("outputs", {}).get("wav")
            if not wav_rel:
                raise SystemExit(f"ERROR: Job {aid} finished without wav output: {st}")
            dl_url = f"{url}/api/audio/jobs/{aid}/file/{urllib.parse.quote(wav_rel)}?download=1"
            _download_file(dl_url, tok, out_path)
            print(f"[Remote PC] Downloaded {out_path} ({round(out_path.stat().st_size / 1024, 1)} KB)", flush=True)
            return 0
        if status in ("error", "cancelled"):
            raise SystemExit(f"ERROR: Remote audio job {aid} failed: {st.get('stage')} | logs={st.get('logs', [])[-3:]}")
        print(f"  ... {status} ({st.get('progress', 0)}%) {st.get('stage', '')}", flush=True)


def cmd_render(args: argparse.Namespace) -> int:
    url, tok = _env_cfg(args)
    zip_path = Path(args.zip).resolve()
    if not zip_path.exists():
        raise SystemExit(f"ERROR: Bundle zip not found: {zip_path}")
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"[Remote PC] Uploading {zip_path.name} ({round(zip_path.stat().st_size / 1048576, 2)} MB)...", flush=True)
    up = _upload_file(f"{url}/api/upload?filename={urllib.parse.quote(zip_path.name)}", tok, zip_path)
    jid = up["id"]
    print(f"[Remote PC] Uploaded as job '{jid}'. Starting RTX 4060 render...", flush=True)
    _req_json(
        f"{url}/api/jobs/{jid}/render",
        tok,
        method="POST",
        payload={
            "composition": args.composition or None,
            "crf": args.crf,
            "concurrency": args.concurrency,
            "run_qa": not args.skip_qa,
            "render_thumb": True,
        },
        timeout=30,
    )
    last_stage = ""
    while True:
        time.sleep(5.0)
        st = _req_json(f"{url}/api/jobs/{jid}", tok, timeout=20)
        status = st.get("status")
        stage = f"{status} ({st.get('progress', 0)}%) {st.get('stage', '')}"
        if stage != last_stage:
            print(f"  ... {stage}", flush=True)
            last_stage = stage
        if status == "done":
            outs = st.get("outputs", {})
            downloaded: list[str] = []
            # Skip downloading massive multi-hundred-MB 2K MP4 back over ngrok by default (it's already on user's PC!).
            # Download cover thumb + sampled QA sheets + QA report so the cloud agent can verify visually in ~2 seconds.
            if args.download_video and outs.get("video"):
                rel = outs["video"]
                dst = out_dir / Path(rel).name
                _download_file(f"{url}/api/jobs/{jid}/file/{urllib.parse.quote(rel)}?download=1", tok, dst)
                downloaded.append(str(dst))
            if outs.get("thumb"):
                rel = outs["thumb"]
                dst = out_dir / Path(rel).name
                _download_file(f"{url}/api/jobs/{jid}/file/{urllib.parse.quote(rel)}?download=1", tok, dst)
                downloaded.append(str(dst))
            sheets = outs.get("qa_sheets", [])
            if len(sheets) > 8:
                step = max(1, len(sheets) // 8)
                sampled = [sheets[i] for i in range(0, len(sheets), step)][:7] + [sheets[-1]]
                sheets = list(dict.fromkeys(sampled))
            for rel in sheets:
                dst = out_dir / Path(rel).name
                _download_file(f"{url}/api/jobs/{jid}/file/{urllib.parse.quote(rel)}?download=1", tok, dst)
                downloaded.append(str(dst))
            pc_video = outs.get("video_path") or outs.get("video") or ""
            print(f"[Remote PC] RENDER DONE on PC! Final 2K MP4: {pc_video} ({outs.get('video_size_mb', '?')} MB)", flush=True)
            if st.get("qa_summary"):
                print("[Remote PC] QA SUMMARY:\n" + str(st["qa_summary"]), flush=True)
            print(f"[Remote PC] Downloaded {len(downloaded)} verification files -> {out_dir}", flush=True)
            for d in downloaded:
                print(f"  - {d}", flush=True)
            return 0
        if status in ("error", "cancelled"):
            raise SystemExit(f"ERROR: Remote render job {jid} failed: {st.get('stage')} | logs={st.get('logs', [])[-5:]}")


def cmd_pull_list(args: argparse.Namespace) -> int:
    url, tok = _env_cfg(args)
    q = f"?q={urllib.parse.quote(args.query)}" if args.query else ""
    res = _req_json(f"{url}/api/remote/files{q}", tok, timeout=30)
    print(json.dumps(res, indent=2))
    return 0


def cmd_pull(args: argparse.Namespace) -> int:
    url, tok = _env_cfg(args)
    params: dict[str, str] = {}
    if args.path:
        params["path"] = args.path
    if args.name:
        params["name"] = args.name
    if not params:
        raise SystemExit("ERROR: Pass --path '<PC path>' or --name '<filename>'")
    out_path = Path(args.out).resolve()
    dl_url = f"{url}/api/remote/pull?{urllib.parse.urlencode(params)}"
    print(f"[Remote PC] Pulling file from user's PC -> {out_path}...", flush=True)
    _download_file(dl_url, tok, out_path)
    print(f"[Remote PC] Downloaded {out_path} ({round(out_path.stat().st_size / 1048576, 2)} MB)", flush=True)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Voidmetric v6.5 Remote PC Bridge Client")
    ap.add_argument("--url", help="Override VOIDMETRIC_PC_URL")
    ap.add_argument("--token", help="Override VOIDMETRIC_PC_TOKEN")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_ping = sub.add_parser("ping", help="Check remote RTX 4060 PC connection & auth")
    p_ping.set_defaults(func=cmd_ping)

    p_aud = sub.add_parser("audio", help="Generate Kokoro / F5-TTS / MOSS-SFX / ACE-Step audio on user's RTX 4060")
    p_aud.add_argument("--engine", required=True, choices=["kokoro", "f5tts", "moss-sfx", "acestep"])
    p_aud.add_argument("--text", default="", help="Narration script (kokoro / f5tts)")
    p_aud.add_argument("--prompt", default="", help="SFX or BGM prompt (moss-sfx / acestep)")
    p_aud.add_argument("--voice", default="am_michael")
    p_aud.add_argument("--speed", type=float, default=1.06)
    p_aud.add_argument("--duration", type=float, default=4.0)
    p_aud.add_argument("--steps", type=int, default=35)
    p_aud.add_argument("--bpm", type=int, default=115)
    p_aud.add_argument("--ref-audio", default="")
    p_aud.add_argument("--ref-text", default="")
    p_aud.add_argument("--name", default="")
    p_aud.add_argument("--out", required=True, help="Local output .wav path")
    p_aud.set_defaults(func=cmd_audio)

    p_ren = sub.add_parser("render", help="Upload package-pc .zip, render 2K 30fps on RTX 4060, and download MP4 + QA")
    p_ren.add_argument("--zip", required=True, help="Path to package-pc .zip bundle")
    p_ren.add_argument("--out-dir", required=True, help="Directory to save downloaded MP4, thumb & QA frames")
    p_ren.add_argument("--composition", default="", help="Remotion composition id (default: server auto-picks EpisodeShort2K)")
    p_ren.add_argument("--crf", type=int, default=16)
    p_ren.add_argument("--concurrency", type=int, default=4)
    p_ren.add_argument("--skip-qa", action="store_true")
    p_ren.add_argument("--download-video", action="store_true", help="Also pull the full 2K MP4 back to cloud (disabled by default to avoid 500+ MB tunnel hangs)")
    p_ren.set_defaults(func=cmd_render)

    p_plist = sub.add_parser("pull-list", help="List .zip/.glb/.vrm/.fbx files available in user's allowlisted PC folders")
    p_plist.add_argument("--query", default="", help="Optional substring filter")
    p_plist.set_defaults(func=cmd_pull_list)

    p_pull = sub.add_parser("pull", help="Pull an allowed .zip/.glb/.vrm/.fbx directly from the user's PC (no manual upload needed!)")
    p_pull.add_argument("--path", default="", help="Exact local path on user's PC inside allowlisted folders")
    p_pull.add_argument("--name", default="", help="Filename to search across allowlisted PC folders")
    p_pull.add_argument("--out", required=True, help="Destination path in workspace")
    p_pull.set_defaults(func=cmd_pull)

    args = ap.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())

