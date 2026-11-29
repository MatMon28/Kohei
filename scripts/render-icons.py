#!/usr/bin/env python3
"""Renders every raster icon from public/favicon.svg (docs/pwa.md, docs/android-apk.md).

  pip install playwright && python3 -m playwright install chromium   (once)
  python3 scripts/render-icons.py

Writes the PWA icons in public/icons/ and the Android launcher artwork in android/app/src/main/res/mipmap-*.
"""
import asyncio
import re
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG = (ROOT / 'public' / 'favicon.svg').read_text()
ART = re.search(r'<g class="kh-art".*?</g>', SVG, re.S).group(0)
TILE = '#C9EFD3'


def full_bleed(scale: float) -> str:
    """Square without rounded corners; the artwork is scaled about the centre (maskable / iOS / adaptive)."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{TILE}"/>'
            f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{ART}</g></svg>')


def foreground(scale: float) -> str:
    """Transparent adaptive-icon foreground (108 dp canvas, artwork inside the 66 dp safe circle)."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{ART}</g></svg>')


def round_icon() -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="242" fill="{TILE}" stroke="#9ADBB0" stroke-width="28"/>'
            f'<g transform="translate(256 256) scale(0.8) translate(-256 -256)">{ART}</g></svg>')


PWA = [('icon-192.png', 192, SVG), ('icon-512.png', 512, SVG), ('maskable-512.png', 512, full_bleed(0.72)), ('apple-touch-icon.png', 180, full_bleed(0.86))]
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


async def main() -> None:
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()

        async def render(svg: str, size: int, target: Path) -> None:
            target.parent.mkdir(parents=True, exist_ok=True)
            await page.set_viewport_size({'width': size, 'height': size})
            await page.set_content(f'<style>html,body{{margin:0;background:transparent}}svg{{display:block;width:{size}px;height:{size}px}}</style>{svg}')
            await page.screenshot(path=str(target), omit_background=True)

        for name, size, svg in PWA:
            await render(svg, size, ROOT / 'public' / 'icons' / name)
        res = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
        for density, factor in DENSITIES.items():
            folder = res / f'mipmap-{density}'
            await render(SVG, round(48 * factor), folder / 'ic_launcher.png')
            await render(round_icon(), round(48 * factor), folder / 'ic_launcher_round.png')
            await render(foreground(0.5), round(108 * factor), folder / 'ic_launcher_foreground.png')
        await browser.close()
    print('Icons rendered.')


asyncio.run(main())
