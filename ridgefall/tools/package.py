"""Build the two local ZIP archives from an explicit list of release files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

root = Path(__file__).resolve().parents[1]
player = ["index.html", "relay.cjs", "双人联机.command", "开始游戏.txt"]
developer = player + [
    "README.md", ".gitignore", "server.mjs", "package.json", "package-lock.json",
    "assets/title.woff", "assets/ridgefall.png", "docs/art.md", "docs/references.md",
    "docs/verification.md", "tools/package.py"
]
if (root / "docs/实机预览.mp4").is_file():
    developer.append("docs/实机预览.mp4")
for pattern in ("src/**/*.js", "src/**/*.css", "src/index.html", "tools/*.mjs", "tests/*.mjs", "docs/screens/*.jpg"):
    developer.extend(p.relative_to(root).as_posix() for p in sorted(root.glob(pattern)))


def pack(name, folder, files):
    destination = root.parent / ("越岭行动-" + name + ".zip")
    with ZipFile(destination, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for rel in files:
            item = root / rel
            assert item.is_file() and not item.is_symlink(), rel
            fmt = ZIP_STORED if item.suffix in (".png", ".mp4", ".jpg") else ZIP_DEFLATED
            archive.write(item, folder + "/" + rel, compress_type=fmt)
    with ZipFile(destination) as archive:
        assert archive.testzip() is None
        assert len(set(archive.namelist())) == len(files)
        assert archive.getinfo(folder + "/双人联机.command").external_attr >> 16 & 0o111 == 0o111
        assert b"window.testApp" not in archive.read(folder + "/index.html")
    print(destination.name, len(files), "files,", round(destination.stat().st_size / 1048576, 2), "MiB")


pack("试玩包", "越岭行动", player)
pack("开发包", "ridgefall", developer)
