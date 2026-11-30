#!/usr/bin/env python3
"""Renders every raster icon and monochrome notification icon from public/kohei-icon-light.svg (docs/pwa.md, docs/android-apk.md).

  pip install playwright && python3 -m playwright install chromium   (once)
  python3 scripts/render-icons.py

Writes the PWA & notification icons in public/icons/, the Android launcher artwork in
android/app/src/main/res/mipmap-*, and the Android status-bar notification icons in
android/app/src/main/res/drawable-*/ic_stat_kohei.png.
"""
import asyncio
import re
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG = (ROOT / 'public' / 'kohei-icon-light.svg').read_text(encoding='utf-8')
INNER = re.search(r'<svg[^>]*>(.*)</svg>', SVG, re.S).group(1)
MONO_INNER = re.sub(r'#[0-9a-fA-F]{6}', '#FFFFFF', INNER)
TILE = '#EFE9DD'


def composited(scale: float, bg: str = TILE) -> str:
    """Square icon compositing the transparent mark over the Classic Light canvas."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{bg}"/>'
            f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{INNER}</g></svg>')


def foreground(scale: float) -> str:
    """Transparent adaptive-icon foreground (108 dp canvas, artwork inside the 66 dp safe circle)."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{INNER}</g></svg>')


def round_icon() -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="242" fill="{TILE}" stroke="#D8CEBC" stroke-width="24"/>'
            f'<g transform="translate(256 256) scale(0.74) translate(-256 -256)">{INNER}</g></svg>')


def monochrome_white(scale: float = 0.88) -> str:
    """Pure #FFFFFF silhouette on transparent background for Web/Android notification icons."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{MONO_INNER}</g></svg>')


PWA = [
    ('icon-192.png', 192, composited(0.78)),
    ('icon-512.png', 512, composited(0.78)),
    ('maskable-512.png', 512, composited(0.68)),
    ('apple-touch-icon.png', 180, composited(0.78)),
    ('notification-badge.png', 96, monochrome_white(0.88)),
]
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
            await render(composited(0.78), round(48 * factor), folder / 'ic_launcher.png')
            await render(round_icon(), round(48 * factor), folder / 'ic_launcher_round.png')
            await render(foreground(0.5), round(108 * factor), folder / 'ic_launcher_foreground.png')
            drawable = res / f'drawable-{density}'
            await render(monochrome_white(0.88), round(24 * factor), drawable / 'ic_stat_kohei.png')
        await browser.close()
    print('Icons rendered.')


asyncio.run(main())
