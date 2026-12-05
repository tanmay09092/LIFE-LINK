"""Refresh the expandable code listings in README.md after editing the project."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
readme = root / "README.md"
marker = "<!-- GENERATED SOURCE LISTINGS -->"
intro = readme.read_text(encoding="utf-8").split(marker)[0].rstrip()
sections = [intro, marker, "## Source code"]
files = [root / "index.html", root / "package.json", root / "vite.config.js",
         root / "backend/requirements.txt"]
for folder in ["src", "backend", "tests", "scripts"]:
    base = root / folder
    # Backend has a local virtual environment; include only project-owned Python sources.
    paths = base.rglob("*") if folder == "src" else base.glob("*")
    files.extend(sorted(p for p in paths if p.is_file() and p.suffix in {".js",".jsx",".css",".py",".mjs"}))
languages = {".js":"javascript",".jsx":"jsx",".css":"css",".json":"json",".py":"python",".mjs":"javascript",".html":"html",".txt":"text"}
for path in files:
    name = path.relative_to(root).as_posix()
    sections.append(f"<details><summary>{name}</summary>\n\n[Open file]({name})\n\n~~~~{languages[path.suffix]}\n{path.read_text(encoding='utf-8').rstrip()}\n~~~~\n\n</details>")
readme.write_text("\n\n".join(sections)+"\n", encoding="utf-8")
