#!/usr/bin/env python3
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

SHARED_EXTENSION_FILES = ["traffic.js", "indicator.js"]
SHARED_PREFS_FILES = ["preferences.js"]

ESM_EXTENSION_HEADER = """import Clutter from 'gi://Clutter'
import Gio from 'gi://Gio'
import GLib from 'gi://GLib'
import St from 'gi://St'

import * as Main from 'resource:///org/gnome/shell/ui/main.js'
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js'
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js'
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js'
"""

ESM_PREFS_HEADER = """import Adw from 'gi://Adw'
import Gio from 'gi://Gio'
import Gtk from 'gi://Gtk'

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js'
"""

LEGACY_EXTENSION_HEADER = """const { Clutter, Gio, GLib, St } = imports.gi
const Main = imports.ui.main
const PanelMenu = imports.ui.panelMenu
const PopupMenu = imports.ui.popupMenu
"""

LEGACY_PREFS_HEADER = """const { Adw, Gio, Gtk } = imports.gi
"""

IMPORT_STATEMENT = re.compile(
    r"^import\s+(?:[^'\"]+\s+from\s+)?['\"][^'\"]+['\"]\s*;?\s*$",
    re.MULTILINE,
)
ESLINT_COMMENT = re.compile(
    r"^\s*(?:/\*\s*eslint-[^*]+\*/|//\s*eslint-disable-next-line.*)\s*$",
    re.MULTILINE,
)


def read_text(path):
    return path.read_text(encoding="utf-8")


def strip_imports(text):
    result = IMPORT_STATEMENT.sub("", text)
    for line in result.splitlines():
        if line.startswith("import "):
            raise SystemExit(f"Could not strip import statement: {line}")
    return result


def strip_exports(text):
    lines = []
    for line in text.splitlines(keepends=True):
        if line.startswith("export "):
            line = line[len("export ") :]
        lines.append(line)
    return "".join(lines)


def clean_generated(text):
    text = ESLINT_COMMENT.sub("", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip() + "\n"


def collect_shared(names):
    parts = []
    for name in names:
        path = ROOT / "src" / "shared" / name
        text = read_text(path)
        parts.append(clean_generated(strip_exports(strip_imports(text))))
    return "\n".join(parts)


def generate_extension_js(loader):
    shared = collect_shared(SHARED_EXTENSION_FILES)
    wrapper = strip_imports(read_text(ROOT / "src" / loader / "extension.js")).strip() + "\n"
    header = ESM_EXTENSION_HEADER if loader == "esm" else LEGACY_EXTENSION_HEADER
    return clean_generated(header + "\n" + shared + "\n" + wrapper)


def generate_prefs_js(loader):
    shared = collect_shared(SHARED_PREFS_FILES)
    wrapper = strip_imports(read_text(ROOT / "src" / loader / "prefs.js")).strip() + "\n"
    header = ESM_PREFS_HEADER if loader == "esm" else LEGACY_PREFS_HEADER
    return clean_generated(header + "\n" + shared + "\n" + wrapper)


def target_configs():
    metadata = json.loads(read_text(ROOT / "metadata.json"))
    shell_versions = metadata["shell-version"]
    esm_versions = [version for version in shell_versions if int(str(version).split(".")[0]) >= 45]
    legacy_versions = [
        version for version in shell_versions if int(str(version).split(".")[0]) < 45
    ]
    if not esm_versions:
        raise SystemExit("metadata.json must include at least one GNOME Shell 45+ version")
    if not legacy_versions:
        raise SystemExit("metadata.json must include at least one GNOME Shell <45 version")
    return metadata, [
        {
            "name": "esm",
            "shell_versions": esm_versions,
            "compiled_schema": False,
            "output": f"{metadata['uuid']}.shell-extension.zip"
        },
        {
            "name": "legacy",
            "shell_versions": legacy_versions,
            "compiled_schema": True,
            "output": f"{metadata['uuid']}-legacy.shell-extension.zip"
        }
    ]


def compile_schemas(schemas_dir, destination):
    tool = shutil.which("glib-compile-schemas")
    if not tool:
        raise SystemExit("glib-compile-schemas is required to build the legacy package")
    shutil.copytree(schemas_dir, destination)
    subprocess.run([tool, str(destination)], check=True)
    return destination / "gschemas.compiled"


def stage_package(metadata, target, staging):
    staging.mkdir(parents=True)
    (staging / "extension.js").write_text(generate_extension_js(target["name"]), encoding="utf-8")
    (staging / "prefs.js").write_text(generate_prefs_js(target["name"]), encoding="utf-8")
    target_metadata = dict(metadata)
    target_metadata["shell-version"] = target["shell_versions"]
    (staging / "metadata.json").write_text(
        json.dumps(target_metadata, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    shutil.copytree(ROOT / "schemas", staging / "schemas")
    compiled_schema = None
    if target["compiled_schema"]:
        compiled_schema = compile_schemas(
            ROOT / "schemas", staging.parent / f"{target['name']}-schema-work"
        )
    return compiled_schema


def normalize_zip(packed, compiled_schema, output):
    compiled_name = "schemas/gschemas.compiled"
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(packed, "r") as source, zipfile.ZipFile(
        output, "w", compression=zipfile.ZIP_DEFLATED
    ) as destination:
        for info in source.infolist():
            if info.filename == compiled_name:
                continue
            destination.writestr(info, source.read(info.filename))
        if compiled_schema is not None:
            info = zipfile.ZipInfo.from_file(compiled_schema, compiled_name)
            info.compress_type = zipfile.ZIP_DEFLATED
            destination.writestr(info, compiled_schema.read_bytes())


def pack_target(metadata, target, staging, compiled_schema, output):
    tool = shutil.which("gnome-extensions")
    if not tool:
        raise SystemExit("gnome-extensions is required to package the extension")
    pack_dir = staging.parent / f"{target['name']}-pack"
    pack_dir.mkdir()
    subprocess.run(
        [
            tool,
            "pack",
            "--force",
            f"--extra-source={ROOT / 'LICENSE'}",
            f"--extra-source={ROOT / 'icons'}",
            f"--out-dir={pack_dir}",
            str(staging),
        ],
        check=True,
    )
    packed = pack_dir / f"{metadata['uuid']}.shell-extension.zip"
    normalize_zip(packed, compiled_schema, output)


def main():
    metadata, targets = target_configs()
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir(parents=True)
    with tempfile.TemporaryDirectory(prefix="clash-party-build-") as temp_dir:
        temp_path = Path(temp_dir)
        for target in targets:
            staging = temp_path / target["name"]
            compiled_schema = stage_package(metadata, target, staging)
            output = DIST / target["output"]
            pack_target(metadata, target, staging, compiled_schema, output)
            print(f"{target['name']}: {output}")
    print(f"Built {len(targets)} packages in {DIST}")


if __name__ == "__main__":
    main()
