#!/usr/bin/env python3
"""Check a PlantUML or Mermaid diagram against the layout budget, then render it to PNG.

Usage:
  python3 diagram.py FILE [--server URL] [--out DIR] [--block N] [--lint-only]

FILE is a .puml/.plantuml/.pu/.iuml file, a .mmd/.mermaid file, or a Markdown file
whose fenced ```plantuml and ```mermaid blocks are checked one by one.

PlantUML renders by POSTing the source to a PlantUML server (--server, or the
PLANTUML_SERVER environment variable). Mermaid renders with mermaid-cli (the MMDC
environment variable, or `mmdc` on PATH). PNGs go to --out, by default a folder in
the system temp directory, so nothing is written next to the source.

Exit code: 0 when every diagram rendered (warnings do not fail), 1 when a diagram
failed to render, 2 on bad usage.
"""

from __future__ import annotations

import argparse
import os
import re
import shlex
import shutil
import struct
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

BUDGET_BOXES = 12
BUDGET_ARROWS = 15
BUDGET_PARTICIPANTS = 8
BUDGET_MESSAGES = 25
BUDGET_ACTIONS = 20
MAX_FAN_OUT = 4
MAX_LABEL_WORDS = 3
PLANTUML_LIMIT = 4096

PUML_EXT = {".puml", ".plantuml", ".pu", ".iuml", ".wsd"}
MERMAID_EXT = {".mmd", ".mermaid"}


@dataclass
class Diagram:
    lang: str
    source: str
    name: str
    first_line: int = 1


@dataclass
class Report:
    kind: str = "structure"
    boxes: set[str] = field(default_factory=set)
    arrows: int = 0
    hidden: int = 0
    max_depth: int = 0
    fan_out: dict[str, int] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)

    def warn(self, line: int | None, msg: str) -> None:
        self.warnings.append(f"line {line}: {msg}" if line else msg)


def label_problems(label: str) -> list[str]:
    label = label.strip().strip('"')
    if not label:
        return []
    problems = []
    if "\\n" in label:
        problems.append("multi-line label")
    words = re.split(r"[\s,]+|\\n", label)
    words = [w for w in words if w]
    if len(words) > MAX_LABEL_WORDS:
        problems.append(f"label has {len(words)} words (max {MAX_LABEL_WORDS})")
    if any(re.fullmatch(r"\d+", w) for w in words):
        problems.append("number on an arrow (put counts in a table)")
    return problems


# --- PlantUML ---------------------------------------------------------------

PUML_NAME = r'(?:\[[^\]]+\]|"[^"]+"|\(\)\s*"[^"]+"|\(\)\s*\w+|[\w.:$]+|\([^)]+\))'
PUML_ARROW = re.compile(
    r"^\s*(?P<left>" + PUML_NAME + r")\s*(?:\"[^\"]*\"\s*)?"
    r"(?P<arrow>[<*o#x}+^|]{0,2}[-.=]+(?:\[[^\]]*\])?(?:(?:up|down|left|right|u|d|l|r)(?=[-.=\[]))?"
    r"[-.=]*(?:\[[^\]]*\])?[-.=]*[>*o#x{+^|]{0,2})"
    r"\s*(?:\"[^\"]*\"\s*)?(?P<right>" + PUML_NAME + r")\s*(?::\s*(?P<label>.*))?$"
)
PUML_DECL = re.compile(
    r"^\s*(?:abstract\s+class|abstract|class|interface|enum|struct|record|component|"
    r"actor|usecase|database|queue|artifact|cloud|node|storage|file|card|agent|boundary|"
    r"control|entity|collections|participant|object|map|json|rectangle|hexagon|stack|"
    r"label|person|system|container|frame|folder|package|namespace|together)\b(?P<rest>.*)$",
    re.IGNORECASE,
)
PUML_BRACKET_DECL = re.compile(r"^\s*\[[^\]]+\](?:.*?\bas\s+(?P<alias>[\w.]+))?")
CONTAINERS = {"package", "namespace", "folder", "frame", "node", "rectangle", "cloud",
              "database", "together", "component", "card", "hexagon", "stack", "storage",
              "system", "container", "boundary"}
SEQUENCE_HINT = re.compile(
    r"^\s*(participant|activate|deactivate|autonumber|alt\b|loop\b|par\b|opt\b|ref over|"
    r"return\b|==)", re.IGNORECASE | re.MULTILINE)
ACTIVITY_HINT = re.compile(r"^\s*(start|stop|:[^;]*;|if\s*\(|fork\b|repeat\b|while\s*\()",
                           re.MULTILINE)


def puml_alias(token: str) -> str:
    token = token.strip()
    token = re.sub(r"^\(\)\s*", "", token)
    return token.strip('"[]()')


def lint_plantuml(src: str) -> Report:
    rep = Report()
    if SEQUENCE_HINT.search(src):
        rep.kind = "sequence"
    elif ACTIVITY_HINT.search(src):
        rep.kind = "activity"
    has_direction = bool(re.search(r"^\s*(left to right|top to bottom) direction",
                                   src, re.MULTILINE))
    has_title = bool(re.search(r"^\s*(title|caption)\b", src, re.MULTILINE))
    stack: list[str] = []
    in_block = None
    declared_depth: dict[str, int] = {}
    edges: list[tuple[str, str, int]] = []

    for n, raw in enumerate(src.splitlines(), 1):
        line = raw.split("'", 1)[0] if not raw.strip().startswith("'") else ""
        s = line.strip()
        if not s or s.startswith("@") or s.startswith("!"):
            continue
        if in_block:
            if re.match(rf"^end\s*{in_block}|^end{in_block}", s, re.IGNORECASE):
                in_block = None
            continue
        m = re.match(r"^(note|legend|header|footer|title)\b(.*)$", s, re.IGNORECASE)
        if m:
            kw, rest = m.group(1).lower(), m.group(2)
            if kw == "note":
                single = ":" in rest or bool(re.search(r'"\s*as\s', rest))
            else:
                single = kw != "legend" and bool(rest.strip())
            if not single:
                in_block = kw
            continue
        if s.lower().startswith("skinparam") and s.endswith("{"):
            stack.append("skin")
            continue
        if s == "}":
            if stack:
                stack.pop()
            continue
        if re.match(r"^(skinparam|hide|show|caption|scale|left to right|top to bottom)\b", s, re.IGNORECASE):
            continue

        am = PUML_ARROW.match(line)
        if am and re.search(r"[-.=]", am.group("arrow")):
            arrow = am.group("arrow")
            left, right = puml_alias(am.group("left")), puml_alias(am.group("right"))
            if "hidden" in arrow:
                rep.hidden += 1
                continue
            rep.arrows += 1
            for b in (left, right):
                rep.boxes.add(b)
            if arrow.startswith("<") and arrow.endswith(">"):
                rep.warn(n, f"two-way arrow `{arrow}`: draw the main direction only")
            elif rep.kind == "structure" and not re.search(r"[<>|*o#x{}+^]", arrow):
                rep.warn(n, f"arrow `{arrow}` has no head, so it does not say which way")
            src_node, dst_node = (right, left) if arrow.startswith("<") else (left, right)
            if "|>" not in arrow and "<|" not in arrow:
                rep.fan_out[src_node] = rep.fan_out.get(src_node, 0) + 1
            edges.append((src_node, dst_node, n))
            for p in label_problems(am.group("label") or ""):
                rep.warn(n, p)
            continue

        opens = s.endswith("{")
        dm = PUML_DECL.match(s)
        bm = PUML_BRACKET_DECL.match(s)
        if dm:
            keyword = s.split()[0].lower()
            rest = dm.group("rest")
            alias = re.search(r"\bas\s+([\w.]+)", rest)
            name = alias.group(1) if alias else puml_alias(
                (re.match(r'\s*("[^"]+"|\[[^\]]+\]|[\w.]+)', rest) or re.match(r"(.*)", rest)).group(1))
            if opens and keyword in CONTAINERS:
                stack.append("container")
                depth = stack.count("container")
                rep.max_depth = max(rep.max_depth, depth)
                declared_depth[name] = -depth
                continue
            if keyword != "together":
                rep.boxes.add(name)
                declared_depth[name] = stack.count("container")
            if opens:
                stack.append("body")
        elif bm:
            name = bm.group("alias") or puml_alias(s[: s.index("]") + 1])
            rep.boxes.add(name)
            declared_depth[name] = stack.count("container")

    if rep.kind == "activity":
        actions = re.findall(r"^\s*:.*?;\s*$", src, re.MULTILINE | re.DOTALL)
        rep.boxes = {f"action {i}" for i in range(len(actions))}
        rep.arrows = 0
        if len(actions) > BUDGET_ACTIONS:
            rep.warn(None, f"{len(actions)} actions (budget about {BUDGET_ACTIONS}): split the flow")
    elif rep.kind == "sequence":
        if len(rep.boxes) > BUDGET_PARTICIPANTS:
            rep.warn(None, f"{len(rep.boxes)} participants (budget {BUDGET_PARTICIPANTS}): split the flow")
        if rep.arrows > BUDGET_MESSAGES:
            rep.warn(None, f"{rep.arrows} messages (budget {BUDGET_MESSAGES}): split the flow")
    elif rep.kind == "structure":
        boxes = {b for b in rep.boxes if declared_depth.get(b, 0) >= 0}
        rep.boxes = boxes
        if len(boxes) > BUDGET_BOXES:
            rep.warn(None, f"{len(boxes)} boxes (budget about {BUDGET_BOXES}): split or merge boxes")
        if rep.arrows > BUDGET_ARROWS:
            rep.warn(None, f"{rep.arrows} arrows (budget about {BUDGET_ARROWS}): cut arrows that do not answer the question")
        if rep.max_depth > 1:
            rep.warn(None, f"packages nested {rep.max_depth} deep: keep one level")
        for src_node, count in sorted(rep.fan_out.items()):
            if count > MAX_FAN_OUT:
                rep.warn(None, f"`{src_node}` has {count} outgoing arrows: group the targets in a package and draw one arrow")
        for a, b, n in edges:
            for node in (a, b):
                if declared_depth.get(node, 0) >= 2:
                    rep.warn(n, f"arrow reaches `{node}`, nested two packages deep")
        if not has_direction:
            rep.warn(None, "no `top to bottom direction` or `left to right direction`")
    if not has_title:
        rep.warn(None, "no title or caption: state the question the diagram answers")
    return rep


# --- Mermaid ----------------------------------------------------------------

MM_LINK = re.compile(
    r"(?P<link><?(?:-{2,}|={2,}|-\.+-|~{3,})[>xo]?|<?--\s[^->|]+\s-->|<?-\.\s[^.|]+\s\.->|<?==\s[^=|]+\s==>)"
    r"\s*(?:\|(?P<label>[^|]*)\|)?")
MM_NODE = re.compile(r"([A-Za-z_][\w-]*)\s*(?=[\[({>]|$|\s|&|:::)")
MM_SKIP = re.compile(r"^\s*(%%|classDef|class\s|style|linkStyle|click|direction|end\s*$|title|accTitle|accDescr)")


def lint_mermaid(src: str) -> Report:
    rep = Report()
    body = re.sub(r"^---\n.*?\n---\n", "", src, flags=re.DOTALL)
    first = next((ln.strip() for ln in body.splitlines() if ln.strip() and not ln.strip().startswith("%%")), "")
    head = first.split()[0] if first else ""
    if head == "sequenceDiagram":
        rep.kind = "sequence"
        for ln in body.splitlines()[1:]:
            s = ln.strip()
            m = re.match(r"^(participant|actor)\s+(\S+)", s)
            if m:
                rep.boxes.add(m.group(2))
            m = re.match(r"^(\w+)\s*(<<-{1,2}>>|-{1,2}>>|-{1,2}>|-{1,2}x|-{1,2}\))\s*[+-]?(\w+)\s*:", s)
            if m:
                rep.arrows += 1
                rep.boxes.update({m.group(1), m.group(3)})
        if len(rep.boxes) > BUDGET_PARTICIPANTS:
            rep.warn(None, f"{len(rep.boxes)} participants (budget {BUDGET_PARTICIPANTS}): split the flow")
        if rep.arrows > BUDGET_MESSAGES:
            rep.warn(None, f"{rep.arrows} messages (budget {BUDGET_MESSAGES}): split the flow")
        return rep
    if head not in ("flowchart", "graph"):
        rep.kind = head or "unknown"
        return rep
    if len(first.split()) < 2:
        rep.warn(None, "no direction: write `flowchart TD` or `flowchart LR`")
    if not re.search(r"^title:", src, re.MULTILINE):
        rep.warn(None, "no `title:` in the frontmatter: state the question the diagram answers")
    depth = 0
    groups: set[str] = set()
    for n, ln in enumerate(body.splitlines()[1:], 2):
        s = ln.strip()
        if not s or s.startswith("%%"):
            continue
        if s.startswith("subgraph"):
            gm = re.match(r"subgraph\s+([\w-]+)", s)
            if gm:
                groups.add(gm.group(1))
            depth += 1
            rep.max_depth = max(rep.max_depth, depth)
            continue
        if s == "end":
            depth = max(0, depth - 1)
            continue
        if MM_SKIP.match(s):
            continue
        clean = re.sub(r'"[^"]*"', '""', s)
        clean = re.sub(r"\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|>[^\]]*\]", "", clean)
        links = list(MM_LINK.finditer(clean))
        nodes_in = re.split(r"\s*(?:<?(?:-{2,}|={2,}|-\.+-|~{3,})[>xo]?|<?--\s[^->|]+\s-->|<?-\.\s[^.|]+\s\.->)\s*(?:\|[^|]*\|)?\s*", clean)
        for chunk in nodes_in:
            for node in re.split(r"\s*&\s*", chunk):
                m = MM_NODE.match(node.strip())
                if m:
                    rep.boxes.add(m.group(1))
        for i, lm in enumerate(links):
            link = lm.group("link")
            if link.startswith("~"):
                rep.hidden += 1
                continue
            sources = [x.strip() for x in nodes_in[i].split("&")] if i < len(nodes_in) else []
            targets = re.split(r"\s*&\s*", nodes_in[i + 1]) if i + 1 < len(nodes_in) else [""]
            rep.arrows += max(1, len(sources)) * len(targets)
            if link.startswith("<") and link[-1] in ">xo":
                rep.warn(n, "two-way link: draw the main direction only")
            text = lm.group("label") or ""
            inline = re.match(r"<?(?:--|-\.|==)\s(.+?)\s(?:-->|\.->|==>)", link)
            if inline:
                text = inline.group(1)
            for p in label_problems(text):
                rep.warn(n, p)
            for source in sources:
                m = MM_NODE.match(source)
                if m:
                    rep.fan_out[m.group(1)] = rep.fan_out.get(m.group(1), 0) + len(targets)
    rep.boxes -= groups
    if len(rep.boxes) > BUDGET_BOXES:
        rep.warn(None, f"{len(rep.boxes)} nodes (budget about {BUDGET_BOXES}): split or merge nodes")
    if rep.arrows > BUDGET_ARROWS:
        rep.warn(None, f"{rep.arrows} links (budget about {BUDGET_ARROWS}): cut links that do not answer the question")
    if rep.max_depth > 1:
        rep.warn(None, f"subgraphs nested {rep.max_depth} deep: keep one level")
    for node, count in sorted(rep.fan_out.items()):
        if count > MAX_FAN_OUT:
            rep.warn(None, f"`{node}` has {count} outgoing links: group the targets in a subgraph and link to it")
    return rep


# --- Rendering --------------------------------------------------------------

def png_size(path: Path) -> tuple[int, int]:
    with path.open("rb") as fh:
        head = fh.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return (0, 0)
    return struct.unpack(">II", head[16:24])


def post(url: str, data: bytes) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, method="POST",
                                 headers={"Content-Type": "text/plain; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()


def svg_text(svg: bytes) -> list[str]:
    texts = re.findall(rb"<text[^>]*>([^<]*)</text>", svg)
    return [t.decode("utf-8", "replace").replace("&quot;", '"').replace("&#160;", " ") for t in texts]


def render_plantuml(d: Diagram, server: str, out: Path) -> str | None:
    base = server.rstrip("/")
    data = d.source.encode("utf-8")
    status, svg = post(f"{base}/svg", data)
    texts = svg_text(svg)
    joined = " ".join(texts)
    if status != 200 or "Syntax Error" in joined:
        where = next((t for t in texts if re.match(r"\s*\[From .*line \d+", t) or re.match(r"\s*line \d+", t)), "")
        detail = next((t for t in texts if "Syntax Error" in t or "error" in t.lower()), "")
        return f"syntax error (HTTP {status}) {where.strip()} {detail.strip()}".strip()
    if "An error has occurred" in joined or "has crashed" in joined:
        cause = next((t for t in texts if "An error has occurred" in t), "PlantUML crashed")
        return f"PlantUML crashed: {cause.strip()} (an unsupported pragma such as `!pragma layout elk`?)"
    status, png = post(f"{base}/png", data)
    if status != 200:
        return f"PNG request failed with HTTP {status}"
    out.write_bytes(png)
    return None


def render_mermaid(d: Diagram, out: Path) -> str | None:
    cmd = os.environ.get("MMDC")
    argv = shlex.split(cmd) if cmd else ([shutil.which("mmdc")] if shutil.which("mmdc") else None)
    if not argv:
        return ("no Mermaid renderer: install mermaid-cli (`npm i -g @mermaid-js/mermaid-cli`) or set "
                "MMDC, e.g. MMDC='npx -y @mermaid-js/mermaid-cli'")
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "d.mmd"
        src.write_text(d.source, encoding="utf-8")
        base = argv + ["-i", str(src), "-o", str(out), "-b", "white", "-s", "2"]
        res = subprocess.run(base, capture_output=True, text=True)
        if res.returncode != 0 and re.search(r"sandbox|Failed to launch", res.stderr):
            cfg = Path(tmp) / "puppeteer.json"
            cfg.write_text('{"args": ["--no-sandbox"]}', encoding="utf-8")
            res = subprocess.run(base + ["-p", str(cfg)], capture_output=True, text=True)
        if res.returncode != 0 or not out.exists():
            err = [ln for ln in res.stderr.splitlines() if ln.strip() and not ln.startswith("    at ")]
            return "mermaid-cli failed: " + (" | ".join(err[:4]) or f"exit {res.returncode}")
    return None


# --- Input ------------------------------------------------------------------

FENCE = re.compile(r"^(?P<fence>`{3,}|~{3,})\s*(?P<lang>plantuml|puml|mermaid)\s*$", re.IGNORECASE)


def load(path: Path) -> list[Diagram]:
    text = path.read_text(encoding="utf-8")
    ext = path.suffix.lower()
    stem = re.sub(r"[^\w.-]+", "_", path.stem)
    if ext in PUML_EXT:
        blocks = re.findall(r"@start\w+.*?@end\w+", text, flags=re.DOTALL) or [text]
        return [Diagram("plantuml", b, f"{stem}-{i}" if len(blocks) > 1 else stem)
                for i, b in enumerate(blocks, 1)]
    if ext in MERMAID_EXT:
        return [Diagram("mermaid", text, stem)]
    diagrams: list[Diagram] = []
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        m = FENCE.match(lines[i])
        if not m:
            i += 1
            continue
        fence, lang = m.group("fence"), m.group("lang").lower()
        j = i + 1
        while j < len(lines) and not lines[j].startswith(fence):
            j += 1
        body = "\n".join(lines[i + 1:j])
        lang = "mermaid" if lang == "mermaid" else "plantuml"
        if lang == "plantuml" and "@start" not in body:
            body = f"@startuml\n{body}\n@enduml"
        diagrams.append(Diagram(lang, body, f"{stem}-{len(diagrams) + 1}", i + 2))
        i = j + 1
    return diagrams


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", type=Path)
    ap.add_argument("--server", default=os.environ.get("PLANTUML_SERVER"),
                    help="PlantUML server base URL (default: $PLANTUML_SERVER)")
    ap.add_argument("--out", type=Path, default=Path(tempfile.gettempdir()) / "diagram-check",
                    help="folder for the PNGs (default: %(default)s)")
    ap.add_argument("--block", type=int, help="only the Nth diagram of the file (1-based)")
    ap.add_argument("--lint-only", action="store_true", help="check the budget, do not render")
    args = ap.parse_args(argv)

    if not args.file.is_file():
        print(f"not a file: {args.file}", file=sys.stderr)
        return 2
    diagrams = load(args.file)
    if args.block:
        if not 1 <= args.block <= len(diagrams):
            print(f"--block {args.block}: the file has {len(diagrams)} diagram(s)", file=sys.stderr)
            return 2
        diagrams = [diagrams[args.block - 1]]
    if not diagrams:
        print("no PlantUML or Mermaid diagram found", file=sys.stderr)
        return 2
    if not args.lint_only:
        args.out.mkdir(parents=True, exist_ok=True)

    failed = False
    for d in diagrams:
        rep = lint_plantuml(d.source) if d.lang == "plantuml" else lint_mermaid(d.source)
        if rep.kind == "sequence":
            counts = f"{len(rep.boxes)} participants, {rep.arrows} messages"
        elif rep.kind == "activity":
            counts = f"{len(rep.boxes)} actions"
        else:
            counts = f"{len(rep.boxes)} boxes, {rep.arrows} arrows, {rep.hidden} hidden"
        print(f"{d.name} ({d.lang} {rep.kind}, from line {d.first_line}): {counts}")
        for w in rep.warnings:
            print(f"  warn: {w}")
        if args.lint_only:
            continue
        out = args.out / f"{d.name}.png"
        if d.lang == "plantuml":
            if not args.server:
                print("  error: no PlantUML server, pass --server or set PLANTUML_SERVER")
                failed = True
                continue
            error = render_plantuml(d, args.server, out)
        else:
            error = render_mermaid(d, out)
        if error:
            print(f"  error: {error}")
            failed = True
            continue
        w, h = png_size(out)
        print(f"  png: {out} ({w}x{h})")
        if d.lang == "plantuml" and max(w, h) >= PLANTUML_LIMIT:
            print(f"  warn: the PNG reaches {PLANTUML_LIMIT} px and is probably cropped; split the diagram")
        elif h and w / h > 3:
            print("  warn: a wide strip; try `top to bottom direction` or split")
        elif w and h / w > 3:
            print("  warn: a tall strip; try `left to right direction` or split")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
