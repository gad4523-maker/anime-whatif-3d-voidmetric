"""Stage a tested patch for the companion renderer outside this workspace root."""

from difflib import unified_diff
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
COMPANION = ROOT.parent / "voidmetric-pc-renderer"


def replace_once(text: str, old: str, new: str, name: str) -> str:
    matches = text.count(old)
    if matches != 1:
        raise RuntimeError(f"{name}: expected one match, found {matches}")
    return text.replace(old, new, 1)


def stage_server(text: str) -> str:
    text = replace_once(text,
        '''            else:
                _log(job, f"[align-voice] Warning: {(r_al.stderr or r_al.stdout)[-180:]}")

        preview_wav''',
        '''            else:
                raise RuntimeError(f"Voice alignment failed: {(r_al.stderr or r_al.stdout)[-300:]}")

        preview_wav''', "batch-align")

    text = replace_once(text,
        '''        if remaster:
            studio_mjs = Path(rjob.get("meta", {}).get("audio_studio_path") or "")
            if studio_mjs.exists():
                with JOBS_LOCK:
                    job["stage"] = "Mastering -14.5 LUFS mix.wav via audio_studio.mjs..."
                    job["progress"] = 94
                r_m = subprocess.run(["node", str(studio_mjs)], cwd=str(studio_mjs.parent), capture_output=True, text=True)
                mix_wav = studio_mjs.parent / "mix.wav"
                if r_m.returncode == 0 and mix_wav.exists():
                    with JOBS_LOCK:
                        rjob["meta"]["has_audio"] = True
                        rjob["meta"]["audio_path"] = str(mix_wav)
                    _save_job(rjob)
                    preview_wav = mix_wav
                    _log(job, f"[audio_studio] {r_m.stdout.strip().splitlines()[-1] if r_m.stdout.strip() else 'Mastered mix.wav!'}")
                else:
                    _log(job, f"[audio_studio] Warning: {(r_m.stderr or r_m.stdout)[-200:]}")

        out_copy = adir / f"{slug}_batch_mix.wav"
        if preview_wav and preview_wav.exists():
            shutil.copy2(preview_wav, out_copy)
        elif items and Path(items[-1]["output"]).exists():
            shutil.copy2(Path(items[-1]["output"]), out_copy)
''',
        '''        if remaster:
            studio_mjs = Path(rjob.get("meta", {}).get("audio_studio_path") or "")
            if not studio_mjs.is_file():
                raise RuntimeError("Mastering requested, but episode audio_studio.mjs is missing.")
            with JOBS_LOCK:
                job["stage"] = "Mastering -14.5 LUFS mix.wav via audio_studio.mjs..."
                job["progress"] = 94
            r_m = subprocess.run(["node", str(studio_mjs)], cwd=str(studio_mjs.parent), capture_output=True, text=True)
            mix_wav = studio_mjs.parent / "mix.wav"
            if r_m.returncode != 0 or not mix_wav.is_file():
                raise RuntimeError(f"Episode mastering failed: {(r_m.stderr or r_m.stdout)[-300:]}")
            with JOBS_LOCK:
                rjob["meta"]["has_audio"] = True
                rjob["meta"]["audio_path"] = str(mix_wav)
            _save_job(rjob)
            preview_wav = mix_wav
            _log(job, f"[audio_studio] {r_m.stdout.strip().splitlines()[-1] if r_m.stdout.strip() else 'Mastered mix.wav!'}")

        out_copy = adir / (f"{slug}_batch_mix.wav" if remaster else f"{slug}_batch_preview.wav")
        if preview_wav and preview_wav.exists():
            shutil.copy2(preview_wav, out_copy)
        elif not remaster and items and Path(items[-1]["output"]).exists():
            shutil.copy2(Path(items[-1]["output"]), out_copy)
        else:
            raise RuntimeError("Requested audio output is missing; the batch cannot be marked complete.")
''', "batch-master")

    text = replace_once(text,
        '''        _log(job, f"EPISODE BATCH COMPLETE in {elapsed}s -> mix ready for Tab 1 2K render!")''',
        '''        _log(job, f"EPISODE BATCH COMPLETE in {elapsed}s -> {'mastered mix ready' if remaster else 'unmastered preview only'}.")''',
        "batch-status")

    text = replace_once(text,
        '''            role = str(body.get("role") or "voice").strip().lower()
            align_voice = bool(body.get("align_voice", False))''',
        '''            role = str(body.get("role") or "voice").strip().lower()
            if role not in {"voice", "music", "sfx"}:
                self._send_json({"error": "Unknown audio injection role."}, 400)
                return
            align_voice = bool(body.get("align_voice", False))''', "inject-role")

    text = replace_once(text,
        '''            ws_root = Path(rjob["meta"]["ws_root"])
            slug = rjob["meta"]["slug"]
            notes: list[str] = []
            if role == "voice":''',
        '''            ws_root = Path(rjob["meta"]["ws_root"])
            slug = rjob["meta"]["slug"]
            ep_audio = ws_root / "projects" / slug / "audio"
            cues_path = ep_audio / "audio_cues.json"
            sfx_cues = None
            cue_frame = body.get("cue_frame")
            if role == "sfx":
                if type(cue_frame) is not int or cue_frame < 0:
                    self._send_json({"error": "Select a nonnegative SFX cue frame in Tab 4."}, 400)
                    return
                sfx_cues = json.loads(cues_path.read_text(encoding="utf-8")) if cues_path.exists() else {}
                if not isinstance(sfx_cues, dict) or not isinstance(sfx_cues.get("cues", []), list):
                    self._send_json({"error": "audio_cues.json must contain an object with a cues array."}, 400)
                    return
                total = int(rjob["meta"].get("total_frames") or sfx_cues.get("total_frames") or 0)
                if total and cue_frame >= total:
                    self._send_json({"error": f"SFX cue frame must be below {total}."}, 400)
                    return
            notes: list[str] = []
            if role == "voice":''', "sfx-validate")

    text = replace_once(text,
        '''                if align_voice and PACK_WHATIF_CLI.exists():
                    r_al = subprocess.run(
                        [
                            sys.executable, str(PACK_WHATIF_CLI), "align-voice",
                            "--input", str(dst), "--wav-out", str(dst),
                            "--words-out", str(dst.parent / "words.json"), "--fps", "30",
                        ],
                        capture_output=True, text=True,
                    )
                    if r_al.returncode == 0:
                        notes.append("Re-aligned words.json via stable-ts!")
                        with JOBS_LOCK:
                            rjob["meta"]["has_words_json"] = True
                    else:
                        notes.append(f"stable-ts align warning: {(r_al.stderr or r_al.stdout)[-180:].strip()}")
''',
        '''                if align_voice:
                    if not PACK_WHATIF_CLI.exists():
                        self._send_json({"error": "Voice alignment requested but whatif_cli.py is missing."}, 500)
                        return
                    al_cmd = [
                        sys.executable, str(PACK_WHATIF_CLI), "align-voice",
                        "--input", str(dst), "--wav-out", str(dst),
                        "--words-out", str(dst.parent / "words.json"), "--fps", "30",
                    ]
                    script_path = ws_root / "projects" / slug / "SCRIPT.md"
                    if script_path.is_file():
                        al_cmd.extend(["--script-text", str(script_path)])
                    r_al = subprocess.run(al_cmd, capture_output=True, text=True)
                    if r_al.returncode != 0:
                        self._send_json({"error": f"Voice was copied but alignment failed: {(r_al.stderr or r_al.stdout)[-240:].strip()}"}, 500)
                        return
                    notes.append("Re-aligned words.json via stable-ts!")
                    with JOBS_LOCK:
                        rjob["meta"]["has_words_json"] = True
''', "inject-voice-align")

    text = replace_once(text,
        '''            else:
                dst = ws_root / "projects" / slug / "audio" / "sfx" / wav_p.name
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(wav_p, dst)
                notes.append(f"Copied -> projects/{slug}/audio/sfx/{wav_p.name}")

            if remaster:''',
        '''            else:
                dst = ep_audio / "sfx" / wav_p.name
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(wav_p, dst)
                rel_name = f"sfx/{wav_p.name}"
                cue = {"kind": "file", "file": rel_name, "f": cue_frame, "lane": "hits", "gain": 0.75}
                rows = sfx_cues.setdefault("cues", [])
                if not any(c.get("kind") == "file" and c.get("file") == rel_name
                           and c.get("f") == cue_frame for c in rows if isinstance(c, dict)):
                    rows.append(cue)
                cues_path.parent.mkdir(parents=True, exist_ok=True)
                staged = cues_path.with_suffix(".json.tmp")
                staged.write_text(json.dumps(sfx_cues, indent=2) + "\\n", encoding="utf-8")
                os.replace(staged, cues_path)
                notes.append(f"Scheduled -> {rel_name} at frame {cue_frame}")

            if remaster:''', "inject-sfx")

    text = replace_once(text,
        '''            if remaster:
                studio_mjs = Path(rjob.get("meta", {}).get("audio_studio_path") or "")
                if studio_mjs.exists():
                    r_m = subprocess.run(["node", str(studio_mjs)], cwd=str(studio_mjs.parent), capture_output=True, text=True)
                    if r_m.returncode == 0:
                        mix_wav = studio_mjs.parent / "mix.wav"
                        with JOBS_LOCK:
                            rjob["meta"]["has_audio"] = mix_wav.exists()
                            rjob["meta"]["audio_path"] = str(mix_wav) if mix_wav.exists() else ""
                        notes.append("Re-mastered mix.wav via audio_studio.mjs!")
                    else:
                        notes.append(f"audio_studio.mjs warning: {(r_m.stderr or r_m.stdout)[-160:].strip()}")
''',
        '''            if remaster:
                studio_mjs = Path(rjob.get("meta", {}).get("audio_studio_path") or "")
                if not studio_mjs.is_file():
                    self._send_json({"error": "Audio copied but mastering requested and audio_studio.mjs is missing."}, 500)
                    return
                r_m = subprocess.run(["node", str(studio_mjs)], cwd=str(studio_mjs.parent), capture_output=True, text=True)
                mix_wav = studio_mjs.parent / "mix.wav"
                if r_m.returncode != 0 or not mix_wav.is_file():
                    self._send_json({"error": f"Audio copied but remastering failed: {(r_m.stderr or r_m.stdout)[-240:].strip()}"}, 500)
                    return
                with JOBS_LOCK:
                    rjob["meta"]["has_audio"] = True
                    rjob["meta"]["audio_path"] = str(mix_wav)
                notes.append("Re-mastered mix.wav via audio_studio.mjs!")
''', "inject-master")
    return text


def stage_html(text: str) -> str:
    text = replace_once(text,
        '''            <div class="toggles" style="margin-bottom:12px;">''',
        '''            <label class="field hidden" id="audioSfxFrameField">
              SFX trigger frame (30 fps; required when injecting SFX)
              <input id="inpAudioSfxFrame" type="number" min="0" step="1" placeholder="e.g. 90 (3 seconds)" />
            </label>
            <div class="toggles" style="margin-bottom:12px;">''', "ui-frame-field")
    text = replace_once(text,
        '''    $("btnAudioInject").onclick = async () => {
      if (!currentAudioId) return;''',
        '''    $("selAudioInjectRole").onchange = () => {
      $("audioSfxFrameField").classList.toggle("hidden", $("selAudioInjectRole").value !== "sfx");
    };
    $("selAudioInjectRole").onchange();
    $("btnAudioInject").onclick = async () => {
      if (!currentAudioId) return;''', "ui-onchange")
    text = replace_once(text,
        '''      if (!rjid) { alert("Upload an episode bundle in Tab 1 first!"); return; }
      $("btnAudioInject").disabled = true;''',
        '''      if (!rjid) { alert("Upload an episode bundle in Tab 1 first!"); return; }
      const role = $("selAudioInjectRole").value;
      const frameText = $("inpAudioSfxFrame").value.trim();
      if (role === "sfx" && (frameText === "" || !Number.isInteger(Number(frameText)) || Number(frameText) < 0)) {
        $("audioInjectErr").textContent = "Enter the SFX trigger frame (0 or a positive integer).";
        $("audioInjectErr").classList.remove("hidden");
        return;
      }
      $("btnAudioInject").disabled = true;''', "ui-validate")
    text = replace_once(text,
        '''          role: $("selAudioInjectRole").value,
          align_voice: $("chkAudioAlign").checked,''',
        '''          role,
          cue_frame: role === "sfx" ? Number(frameText) : undefined,
          align_voice: $("chkAudioAlign").checked,''', "ui-payload")
    return text


def main() -> None:
    changes = []
    for name, transform in [("server.py", stage_server), ("static/index.html", stage_html)]:
        src = (COMPANION / name).read_text(encoding="utf-8")
        dst = transform(src)
        if dst == src:
            raise RuntimeError(f"{name} produced no changes")
        diff = list(unified_diff(src.splitlines(keepends=True), dst.splitlines(keepends=True),
                                 fromfile=f"a/{name}", tofile=f"b/{name}", n=3))
        changes.append(f"diff --git a/{name} b/{name}\n" + "".join(diff))
    output = ROOT / "patches" / "voidmetric-pc-renderer-audio-fixes.patch"
    output.parent.mkdir(exist_ok=True)
    output.write_text("".join(changes), encoding="utf-8")
    print(f"Staged {output} ({output.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
