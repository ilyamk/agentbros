"""Prepare pinned voice-cloning weights, or read lines in a registered voice and time their words (Apple Silicon)."""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
import os
import shutil
import sys
import tempfile
import urllib.request
import wave
from contextlib import contextmanager
from pathlib import Path
from typing import TYPE_CHECKING, NotRequired, TypedDict, cast

if TYPE_CHECKING:
    from collections.abc import Generator

MAX_CHUNK = 1024 * 1024
MINIMUM_PEAK = 1e-4
LANGUAGES = {
    "en": "English",
    "ru": "Russian",
    "zh": "Chinese",
    "ja": "Japanese",
    "ko": "Korean",
    "de": "German",
    "fr": "French",
    "es": "Spanish",
    "it": "Italian",
    "pt": "Portuguese",
}


class PinnedFile(TypedDict):
    """One file of a pinned revision: large files by SHA-256, small ones by their Git blob id."""

    path: str
    bytes: int
    sha256: NotRequired[str]
    gitSha1: NotRequired[str]


class Repo(TypedDict):
    """One Hugging Face repository at one commit."""

    repo: str
    revision: str
    files: list[PinnedFile]


class Model(TypedDict):
    """A model and every repository it opens."""

    id: str
    repos: list[Repo]


class Unit(TypedDict):
    """One line, already directed for this engine."""

    id: str
    text: str
    words: str
    exaggeration: NotRequired[float]


class Request(TypedDict):
    """Trusted payload from the owning CLI."""

    model: str
    language: str
    reference: str
    transcript: str
    seed: int
    units: list[Unit]


def digest(path: Path, pin: PinnedFile) -> bool:
    """Compare one file with its pin without reading it all into memory."""
    if not path.is_file() or path.stat().st_size != pin["bytes"]:
        return False
    if "sha256" in pin:
        with path.open("rb") as stream:
            return hashlib.file_digest(stream, "sha256").hexdigest() == pin["sha256"]
    blob = hashlib.sha1(b"blob %d\0" % pin["bytes"], usedforsecurity=False)
    blob.update(path.read_bytes())
    return blob.hexdigest() == pin.get("gitSha1")


def snapshot(root: Path, repo: Repo) -> Path:
    """Where the Hugging Face cache layout keeps this revision, so libraries find it offline by name."""
    return root / f"models--{repo['repo'].replace('/', '--')}" / "snapshots" / repo["revision"]


def present(root: Path, model: Model) -> bool:
    """Every pinned file is there with its pinned size."""
    return all((file := snapshot(root, repo) / pin["path"]).is_file() and file.stat().st_size == pin["bytes"] for repo in model["repos"] for pin in repo["files"])


def prepare(root: Path, model: Model) -> None:
    """Fetch exactly the pinned files; anything that differs from its pin is refused."""
    for repo in model["repos"]:
        home = snapshot(root, repo)
        for pin in repo["files"]:
            target = home / pin["path"]
            if digest(target, pin):
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            sys.stderr.write(f"{repo['repo']}/{pin['path']} ({pin['bytes'] / 1e6:.0f} MB)\n")
            url = f"https://huggingface.co/{repo['repo']}/resolve/{repo['revision']}/{pin['path']}"
            with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as work:
                temporary = Path(work.name)
                try:
                    # A fixed HTTPS host and a pinned commit; the bytes are checked against the pin below.
                    with urllib.request.urlopen(url, timeout=60) as source:
                        shutil.copyfileobj(source, work, MAX_CHUNK)
                    work.flush()
                    if not digest(temporary, pin):
                        message = f"{pin['path']} differs from its pin"
                        raise ValueError(message)
                    temporary.replace(target)
                finally:
                    temporary.unlink(missing_ok=True)
        refs = home.parent.parent / "refs"
        refs.mkdir(exist_ok=True)
        (refs / "main").write_text(repo["revision"], encoding="utf-8")


@contextmanager
def quiet() -> Generator[None]:
    """Keep library chatter off stdout, which carries one JSON line."""
    with contextlib.redirect_stdout(sys.stderr):
        yield


def options(request: Request, unit: Unit, reference: object) -> dict[str, object]:
    """What each engine's `generate` takes for the same line."""
    language = request["language"]
    name = request["model"]
    if name == "voxcpm2":
        # A directed line clones from the sound alone: continuing the transcript would keep the reference's own mood.
        directed = unit["text"].startswith("(")
        spoken = {} if directed else {"prompt_audio": reference, "prompt_text": request["transcript"]}
        return {"ref_audio": reference, **spoken}
    if name == "qwen3-tts":
        return {"ref_audio": reference, "ref_text": request["transcript"], "lang_code": LANGUAGES[language].lower()}
    if name == "chatterbox":
        return {"ref_audio": reference, "lang_code": language, "exaggeration": unit.get("exaggeration", 0.5)}
    if name == "zonos3":
        return {"ref_audio": reference, "lang_code": language, "seed": request["seed"]}
    return {"ref_audio": reference, "ref_text": request["transcript"], "seed": request["seed"]}


def synthesise(root: Path, models: dict[str, Model], request: Request, output: Path) -> list[dict[str, object]]:
    """Write a WAV per line, then time each line's own words in it."""
    # Only the locked voice-clone environment has these.
    import mlx.core as mx
    import numpy as np
    from mlx_audio.stt.utils import load as load_aligner
    from mlx_audio.tts.utils import load as load_voice
    from mlx_audio.utils import load_audio

    with quiet():
        voice = load_voice(snapshot(root, models[request["model"]]["repos"][0]))
        path = request["reference"]
        reference = path if getattr(voice, "preserve_ref_audio_path", False) is True else load_audio(path, sample_rate=voice.sample_rate)
        for unit in request["units"]:
            mx.random.seed(request["seed"])
            parts = list(voice.generate(unit["text"], **options(request, unit, reference)))
            samples = np.concatenate([np.asarray(part.audio, dtype=np.float32).reshape(-1) for part in parts])
            peak = float(np.max(np.abs(samples))) if samples.size and np.all(np.isfinite(samples)) else 0.0
            if peak <= MINIMUM_PEAK:
                message = f"{unit['id']}: the voice produced no audible audio"
                raise ValueError(message)
            pcm = (samples * (32767 * min(1.0, 0.98 / peak))).astype("<i2")
            with wave.open(str(output / f"{unit['id']}.wav"), "wb") as wav:
                wav.setnchannels(1)
                wav.setsampwidth(2)
                wav.setframerate(parts[0].sample_rate)
                wav.writeframes(pcm.tobytes())
        del voice
        mx.clear_cache()
        aligner = load_aligner(snapshot(root, models["aligner"]["repos"][0]))
        rows: list[dict[str, object]] = []
        for unit in request["units"]:
            file = output / f"{unit['id']}.wav"
            with wave.open(str(file), "rb") as wav:
                seconds, rate = wav.getnframes() / wav.getframerate(), wav.getframerate()
            found = aligner.generate(str(file), text=unit["words"], language=LANGUAGES[request["language"]])
            words = [{"text": item.text, "start": float(item.start_time), "end": float(item.end_time)} for item in found.items]
            rows.append({"id": unit["id"], "durationSec": seconds, "sampleRate": rate, "words": words})
    return rows


def main() -> None:
    """Read one bounded request and emit one JSON line for the CLI."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["prepare", "synthesise"])
    parser.add_argument("cache", type=Path)
    parser.add_argument("rest", nargs="+")
    args = parser.parse_args()
    manifest = cast("list[Model]", json.loads(Path(__file__).with_name("voice-clone-models.json").read_text(encoding="utf-8")))
    models = {model["id"]: model for model in manifest}
    if args.action == "prepare":
        for name in args.rest:
            prepare(args.cache, models[name])
        sys.stdout.write(json.dumps({"models": args.rest}) + "\n")
        return
    request = cast("Request", json.loads(Path(args.rest[0]).read_text(encoding="utf-8")))
    if not all(present(args.cache, models[name]) for name in (request["model"], "aligner")):
        message = "Voice weights are missing; prepare them first"
        raise ValueError(message)
    os.environ.update(HF_HUB_CACHE=str(args.cache), HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
    sys.stdout.write(json.dumps(synthesise(args.cache, models, request, Path(args.rest[1])), ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
