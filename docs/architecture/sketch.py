"""
Turns a Graphviz SVG written by `diagrams` into an Excalidraw-style sketch.

- Hand-drawn font (Virgil, Excalidraw's typeface) on every label
- Cluster boxes get a hachure fill and a double, slightly wobbly outline
- Edges get the same wobble; arrowheads stay crisp so direction reads at a glance
- Node icons are inlined as data URIs, so the SVG is self-contained
- PNG export through headless Chromium (Playwright) or rsvg-convert

The wobble is an SVG displacement filter, so the geometry Graphviz laid out is kept.
"""

from __future__ import annotations

import base64
import mimetypes
import re
import shutil
import subprocess
from pathlib import Path

# Graphviz measures labels with LAYOUT_FONT; the SVG then draws them with SKETCH_FONT
LAYOUT_FONT = "Virgil 3 YOFF"
SKETCH_FONT = "Virgil, Excalifont, 'Comic Neue', cursive"

# Excalidraw's own palette: (stroke, fill) pairs
PALETTE = {
    "blue": ("#1971c2", "#a5d8ff"),
    "green": ("#2f9e44", "#b2f2bb"),
    "yellow": ("#e67700", "#ffec99"),
    "red": ("#e03131", "#ffc9c9"),
    "violet": ("#6741d9", "#d0bfff"),
    "grey": ("#495057", "#e9ecef"),
    "teal": ("#0c8599", "#96f2d7"),
}

DEFS = """
<defs>
  <filter id="sk-a" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="2" seed="4" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="sk-b" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="11" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="3" xChannelSelector="G" yChannelSelector="R"/>
  </filter>
  {patterns}
</defs>
"""

HACHURE = """
  <pattern id="hachure-{name}" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(-41)">
    <rect width="9" height="9" fill="{fill}" fill-opacity="0.22"/>
    <line x1="0" y1="0" x2="0" y2="9" stroke="{fill}" stroke-width="2.6" stroke-linecap="round"/>
  </pattern>"""


def _inline_images(svg: str, base_dir: Path) -> str:
    def repl(m: re.Match) -> str:
        href = m.group(2)
        if href.startswith("data:"):
            return m.group(0)
        path = Path(href)
        if not path.is_absolute():
            path = base_dir / path
        if not path.exists():
            return m.group(0)
        mime = mimetypes.guess_type(path.name)[0] or "image/png"
        data = base64.b64encode(path.read_bytes()).decode()
        return f'{m.group(1)}="data:{mime};base64,{data}"'

    return re.sub(r'(xlink:href|href)="([^"]+)"', repl, svg)


def _color_name(fill: str) -> str | None:
    fill = fill.lower()
    for name, (_, f) in PALETTE.items():
        if f.lower() == fill:
            return name
    return None


def _sketch_clusters(svg: str) -> str:
    """Cluster <g class="cluster"> shapes: hachure fill + double wobbly outline."""

    def repl(m: re.Match) -> str:
        block = m.group(0)
        shape = re.search(r"<(path|polygon)([^>]*)/>", block)
        if not shape:
            return block
        tag, attrs = shape.group(1), shape.group(2)
        fill = re.search(r'fill="([^"]+)"', attrs)
        name = _color_name(fill.group(1)) if fill else None
        stroke = PALETTE[name][0] if name else "#495057"
        fill_ref = f"url(#hachure-{name})" if name else "none"
        bare = re.sub(r'\s(fill|stroke|stroke-width|stroke-dasharray)="[^"]*"', "", attrs)
        dashed = 'stroke-dasharray="10 7"' if "stroke-dasharray" in attrs else ""
        sketch = (
            f'<{tag}{bare} fill="{fill_ref}" stroke="none"/>'
            f'<{tag}{bare} fill="none" stroke="{stroke}" stroke-width="2" {dashed} filter="url(#sk-a)"/>'
            f'<{tag}{bare} fill="none" stroke="{stroke}" stroke-width="1.2" stroke-opacity="0.7" {dashed} filter="url(#sk-b)"/>'
        )
        return block.replace(shape.group(0), sketch)

    return re.sub(r'<g id="clust\d+" class="cluster">.*?</g>', repl, svg, flags=re.S)


def _sketch_edges(svg: str) -> str:
    """Edge line and arrowhead wobble together (one filter), so the head stays on the line."""

    def repl(m: re.Match) -> str:
        block = m.group(0)
        shapes = re.findall(r"<(?:path|polygon)[^>]*/>", block)
        if not shapes:
            return block
        for shp in shapes:
            block = block.replace(shp, "", 1)
        lines = "".join(shp.replace("<path", '<path stroke-linecap="round"') for shp in shapes)
        return block.replace("</g>", f'<g filter="url(#sk-b)">{lines}</g></g>', 1) if block.endswith("</g>") else block

    return re.sub(r'<g id="edge\d+" class="edge">.*?</g>', repl, svg, flags=re.S)


def _font_face() -> str:
    """Embeds the Virgil font file when fontconfig can find it, so any renderer draws it."""
    if not shutil.which("fc-match"):
        return ""
    found = subprocess.run(["fc-match", "-f", "%{file}", "Virgil 3 YOFF"], capture_output=True, text=True).stdout
    path = Path(found)
    if "virgil" not in path.name.lower() or not path.exists():
        print("Virgil font not found: labels fall back to a cursive font")
        return ""
    fmt = {"otf": "opentype", "ttf": "truetype", "woff2": "woff2", "woff": "woff"}.get(path.suffix[1:].lower(), "opentype")
    data = base64.b64encode(path.read_bytes()).decode()
    return f"<style>@font-face{{font-family:'Virgil';src:url(data:font/{path.suffix[1:]};base64,{data}) format('{fmt}');}}</style>"


def sketchify(svg_path: Path, png_path: Path | None = None, scale: float = 1.5) -> Path:
    svg = svg_path.read_text(encoding="utf-8")
    svg = _inline_images(svg, svg_path.parent)
    svg = re.sub(r'font-family="[^"]*"', f'font-family="{SKETCH_FONT}"', svg)
    svg = _sketch_clusters(svg)
    svg = _sketch_edges(svg)

    patterns = "".join(HACHURE.format(name=n, fill=f) for n, (_, f) in PALETTE.items())
    defs = DEFS.format(patterns=patterns).replace("<defs>", "<defs>" + _font_face(), 1)
    svg = re.sub(r"(<svg[^>]*>)", lambda m: m.group(1) + defs, svg, count=1)
    svg_path.write_text(svg, encoding="utf-8")

    if png_path:
        export_png(svg_path, png_path, scale)
    return svg_path


def _png_via_browser(svg_path: Path, png_path: Path, scale: float) -> bool:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return False
    head = svg_path.read_text(encoding="utf-8")[:2000]
    w = float(re.search(r'width="([\d.]+)pt"', head).group(1)) * 4 / 3
    h = float(re.search(r'height="([\d.]+)pt"', head).group(1)) * 4 / 3
    browser_path = shutil.which("chromium-browser") or shutil.which("chromium") or shutil.which("google-chrome")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=browser_path, args=["--no-sandbox"]) if browser_path else p.chromium.launch()
        page = browser.new_page(viewport={"width": int(w) + 1, "height": int(h) + 1}, device_scale_factor=scale)
        page.goto(svg_path.resolve().as_uri())
        page.wait_for_timeout(500)
        page.screenshot(path=str(png_path), omit_background=False)
        browser.close()
    return True


def export_png(svg_path: Path, png_path: Path, scale: float = 2.0) -> None:
    """PNG through headless Chromium (renders the sketch filters faithfully), else rsvg-convert."""
    if _png_via_browser(svg_path, png_path, scale):
        return
    if shutil.which("rsvg-convert"):
        result = subprocess.run(
            ["rsvg-convert", "--zoom", str(scale), "--background-color", "#ffffff", "-o", str(png_path), str(svg_path)],
            capture_output=True,
        )
        if result.returncode == 0:
            return
    print(f"No PNG renderer available: kept {svg_path}, skipped {png_path}")
