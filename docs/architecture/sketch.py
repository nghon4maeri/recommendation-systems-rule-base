"""
Turns a Graphviz SVG written by `diagrams` into an Excalidraw-style sketch.

- Hand-drawn font (Virgil, Excalidraw's typeface) on every label
- Boxes and arrows are redrawn with rough.js (what Excalidraw draws with): hachure fills,
  double hand-drawn outlines, open two-stroke arrowheads; a filter-based fallback otherwise
- Node icons are inlined as data URIs, so the SVG is self-contained
- PNG export through headless Chromium (Playwright) or rsvg-convert

Graphviz still does the layout; only the strokes are redrawn, so positions are unchanged.
"""

from __future__ import annotations

import base64
import mimetypes
import os
import re
import shutil
import subprocess
from pathlib import Path

# Graphviz measures labels with LAYOUT_FONT; the SVG then draws them with SKETCH_FONT
LAYOUT_FONT = "DejaVu Sans Mono"  # about as wide as Virgil, so boxes fit the drawn text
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

SOLID = """
  <pattern id="solid-{name}" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(-41)">
    <rect width="7" height="7" fill="#ffffff"/>
    <line x1="0" y1="0" x2="0" y2="7" stroke="{fill}" stroke-width="3.2" stroke-linecap="round"/>
  </pattern>"""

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


def _sketch_boxes(svg: str, kind: str) -> str:
    """Cluster boxes and icon-less step nodes: hachure fill + double wobbly outline."""

    def repl(m: re.Match) -> str:
        block = m.group(0)
        shape = re.search(r"<(path|polygon)([^>]*)/>", block)
        if not shape:
            return block
        tag, attrs = shape.group(1), shape.group(2)
        fill = re.search(r'fill="([^"]+)"', attrs)
        name = _color_name(fill.group(1)) if fill else None
        if kind == "node" and not name:
            return block  # icon nodes and plain shapes stay as drawn
        stroke = PALETTE[name][0] if name else "#495057"
        fill_ref = f"url(#hachure-{name})" if name else "none"
        if kind == "node" and name:
            fill_ref = f"url(#solid-{name})"
        bare = re.sub(r'\s(fill|stroke|stroke-width|stroke-dasharray)="[^"]*"', "", attrs)
        dashed = 'stroke-dasharray="10 7"' if "stroke-dasharray" in attrs else ""
        sketch = (
            f'<{tag}{bare} fill="{fill_ref}" stroke="none"/>'
            f'<{tag}{bare} fill="none" stroke="{stroke}" stroke-width="2" {dashed} filter="url(#sk-a)"/>'
            f'<{tag}{bare} fill="none" stroke="{stroke}" stroke-width="1.2" stroke-opacity="0.7" {dashed} filter="url(#sk-b)"/>'
        )
        return block.replace(shape.group(0), sketch)

    pattern = r'<g id="clust\d+" class="cluster">.*?</g>' if kind == "cluster" else r'<g id="node\d+" class="node">.*?</g>'
    return re.sub(pattern, repl, svg, flags=re.S)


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
    """Embeds the Virgil font file (VIRGIL_FONT, else fontconfig), so any renderer draws it."""
    found = os.environ.get("VIRGIL_FONT", "")
    if not found and shutil.which("fc-match"):
        found = subprocess.run(["fc-match", "-f", "%{file}", "Virgil 3 YOFF"], capture_output=True, text=True).stdout
    path = Path(found)
    if "virgil" not in path.name.lower() or not path.exists():
        print("Virgil font not found: labels fall back to a cursive font")
        return ""
    fmt = {"otf": "opentype", "ttf": "truetype", "woff2": "woff2", "woff": "woff"}.get(path.suffix[1:].lower(), "opentype")
    data = base64.b64encode(path.read_bytes()).decode()
    return f"<style>@font-face{{font-family:'Virgil';src:url(data:font/{path.suffix[1:]};base64,{data}) format('{fmt}');}}</style>"


HERE = Path(__file__).resolve().parent
ROUGH_JS = HERE / "vendor" / "rough.js"      # rough.js 4.6.6 (MIT), Excalidraw's drawing library
ROUGHEN_JS = HERE / "roughen.js"


def _browser():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return None
    return sync_playwright


def sketchify(svg_path: Path, png_path: Path | None = None, scale: float = 1.5) -> Path:
    """Excalidraw look. With Playwright, boxes and arrows are redrawn by rough.js; otherwise
    an SVG displacement filter approximates it."""
    svg = svg_path.read_text(encoding="utf-8")
    svg = _inline_images(svg, svg_path.parent)
    svg = re.sub(r'font-family="[^"]*"', f'font-family="{SKETCH_FONT}"', svg)
    font = _font_face()

    sync_playwright = _browser()
    if sync_playwright:
        svg = re.sub(r"(<svg[^>]*>)", lambda m: m.group(1) + f"<defs>{font}</defs>", svg, count=1)
        svg = _roughen_in_browser(sync_playwright, svg, svg_path, png_path, scale)
        svg_path.write_text(svg, encoding="utf-8")
        return svg_path

    # Fallback without a browser: wobble filters + pattern fills
    svg = _sketch_boxes(svg, "cluster")
    svg = _sketch_boxes(svg, "node")
    svg = _sketch_edges(svg)
    patterns = "".join(HACHURE.format(name=n, fill=f) + SOLID.format(name=n, fill=f) for n, (_, f) in PALETTE.items())
    defs = DEFS.format(patterns=patterns).replace("<defs>", "<defs>" + font, 1)
    svg = re.sub(r"(<svg[^>]*>)", lambda m: m.group(1) + defs, svg, count=1)
    svg_path.write_text(svg, encoding="utf-8")
    if png_path:
        export_png(svg_path, png_path, scale)
    return svg_path


def _roughen_in_browser(sync_playwright, svg: str, svg_path: Path, png_path: Path | None, scale: float) -> str:
    body = re.sub(r"<\?xml[^>]*>|<!DOCTYPE[^>]*>", "", svg)
    w = float(re.search(r'width="([\d.]+)pt"', body).group(1)) * 4 / 3
    h = float(re.search(r'height="([\d.]+)pt"', body).group(1)) * 4 / 3
    windows = [r"C:\Program Files\Google\Chrome\Application\chrome.exe",
               r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"]
    browser_path = (shutil.which("chromium-browser") or shutil.which("chromium") or shutil.which("google-chrome")
                    or next((p for p in windows if Path(p).exists()), None))
    with sync_playwright() as p:
        launch = {"executable_path": browser_path, "args": ["--no-sandbox"]} if browser_path else {}
        browser = p.chromium.launch(**launch)
        page = browser.new_page(viewport={"width": int(w) + 1, "height": int(h) + 1}, device_scale_factor=scale)
        page.set_content(f"<html><body style='margin:0;background:#fff'>{body}</body></html>")
        page.add_script_tag(path=str(ROUGH_JS))
        page.evaluate(ROUGHEN_JS.read_text(encoding="utf-8"))
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(300)
        out = page.evaluate("new XMLSerializer().serializeToString(document.querySelector('svg'))")
        if png_path:
            page.locator("svg").screenshot(path=str(png_path))
        browser.close()
    return '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n' + out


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
