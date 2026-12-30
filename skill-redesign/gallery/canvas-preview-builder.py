"""
Kohei Skill Redesign — Gemini Chat / AI Studio Standalone Browser Preview Builder

Reads the exported `skill-redesign*.md` (or `.txt`) bundle file(s) produced by
`scripts/export-agent-context.mjs`, extracts the unmodified ESM engine modules
(`skeleton.mjs`, `apparatus.mjs`, `arrows.mjs`, `kinematics.mjs`, `resolve.mjs`,
`renderer.mjs`, `validate.mjs`), `poses.json`, `style.config.json`, and
`families/*.json`, and emits a single offline `comparison-preview.html` that
runs the exact Kohei renderer + validator natively in any browser or Gemini Canvas
via topological Blob-URL ES module loading (zero import errors, zero duplicate IDs).

Usage in Gemini Chat Python Code Execution:
    from canvas_preview_builder import build_comparison_html
    build_comparison_html(
        bundle_paths=["skill-redesign-fx-part1.md", "skill-redesign-fx-part2.md"],
        new_skills=[skill_json_1, skill_json_2],
        out_html="comparison-preview.html",
        ref_pdf="skill-redesign-fx-refs.pdf",   # optional
        new_families={},                         # optional {family_id: dict}
        title="FX Batch Comparison",
    )
"""

import base64
import html as html_mod
import json
import os
import re
from pathlib import Path

REQUIRED_ENGINE_FILES = [
    "skill-redesign/engine/skeleton.mjs",
    "skill-redesign/library/apparatus.mjs",
    "skill-redesign/engine/arrows.mjs",
    "skill-redesign/engine/kinematics.mjs",
    "skill-redesign/engine/resolve.mjs",
    "skill-redesign/engine/renderer.mjs",
    "skill-redesign/engine/validate.mjs",
    "skill-redesign/library/poses.json",
    "skill-redesign/style.config.json",
]

SECTION_RE = re.compile(r"^=== ([^\n]+?) ===\n", re.MULTILINE)


def parse_exported_bundles(bundle_paths):
    """Extract {rel_path: content} from one or more export-agent-context bundles."""
    files = {}
    for bp in bundle_paths:
        text = Path(bp).read_text(encoding="utf-8").replace("\r\n", "\n")
        matches = list(SECTION_RE.finditer(text))
        for idx, m in enumerate(matches):
            rel = m.group(1).strip()
            start = m.end()
            end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
            body = text[start:end]
            # Strip optional markdown code fence (```lang ... ``` or ````lang ... ````)
            fence_m = re.match(r"^(`{3,})[^\n]*\n", body)
            if fence_m:
                fence = fence_m.group(1)
                body = body[fence_m.end():]
                close_idx = body.rfind("\n" + fence)
                if close_idx != -1:
                    body = body[:close_idx] + "\n"
            files[rel] = body
    return files


def _try_render_pdf_pages(ref_pdf_path):
    """Best-effort PDF page rendering to PNG data URIs (works if PyMuPDF or pypdfium2 is installed)."""
    if not ref_pdf_path or not Path(ref_pdf_path).exists():
        return []
    uris = []
    try:
        import fitz  # PyMuPDF

        doc = fitz.open(str(ref_pdf_path))
        for page in doc:
            pix = page.get_pixmap(dpi=150)
            b64 = base64.b64encode(pix.tobytes("png")).decode("ascii")
            uris.append(f"data:image/png;base64,{b64}")
        return uris
    except Exception:
        pass
    try:
        import io
        import pypdfium2 as pdfium

        pdf = pdfium.PdfDocument(str(ref_pdf_path))
        for i in range(len(pdf)):
            pil_img = pdf[i].render(scale=2.0).to_pil()
            buf = io.BytesIO()
            pil_img.save(buf, format="PNG")
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            uris.append(f"data:image/png;base64,{b64}")
        return uris
    except Exception:
        return []


def _encode_png_map(ref_images):
    out = {}
    if not ref_images:
        return out
    for skill_id, val in ref_images.items():
        if isinstance(val, str) and val.startswith("data:image/"):
            out[skill_id] = val
        elif val and Path(val).exists():
            raw = Path(val).read_bytes()
            ext = Path(val).suffix.lower().lstrip(".") or "png"
            mime = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}"
            out[skill_id] = f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"
    return out


def _safe_json_for_script(obj):
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


def build_comparison_html(
    bundle_paths,
    new_skills,
    out_html="comparison-preview.html",
    ref_pdf=None,
    ref_images=None,
    new_families=None,
    title="Kohei Skill Redesign — Comparison Preview",
):
    """Build a self-contained browser preview running the exact Kohei ESM engine + validator."""
    extracted = parse_exported_bundles(bundle_paths)
    missing = [f for f in REQUIRED_ENGINE_FILES if f not in extracted]
    if missing:
        raise FileNotFoundError(
            "Missing required engine/library file(s) in bundle(s): " + ", ".join(missing)
        )

    families = {}
    for rel, body in extracted.items():
        if rel.startswith("skill-redesign/families/") and rel.endswith(".json"):
            fam_id = Path(rel).stem
            families[fam_id] = json.loads(body)
    if new_families:
        families.update(new_families)

    payload = {
        "title": title,
        "modules": {
            "skeleton": extracted["skill-redesign/engine/skeleton.mjs"],
            "apparatus": extracted["skill-redesign/library/apparatus.mjs"],
            "arrows": extracted["skill-redesign/engine/arrows.mjs"],
            "kinematics": extracted["skill-redesign/engine/kinematics.mjs"],
            "resolve": extracted["skill-redesign/engine/resolve.mjs"],
            "renderer": extracted["skill-redesign/engine/renderer.mjs"],
            "validate": extracted["skill-redesign/engine/validate.mjs"],
        },
        "poses": json.loads(extracted["skill-redesign/library/poses.json"]),
        "styleConfig": json.loads(extracted["skill-redesign/style.config.json"]),
        "families": families,
        "skills": new_skills,
        "refImages": _encode_png_map(ref_images),
        "refPdfPages": _try_render_pdf_pages(ref_pdf),
    }

    safe_title = html_mod.escape(title)
    data_json = _safe_json_for_script(payload)

    doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>{safe_title}</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; padding: 16px; font-family: system-ui, -apple-system, sans-serif; background: #f3efe8; color: #1f1b18; }}
  .topbar {{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; padding: 10px 14px; background: #fff; border: 1px solid #d6ccbc; border-radius: 10px; }}
  .topbar h1 {{ margin: 0; font-size: 16px; }}
  .controls {{ display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12px; }}
  select, button {{ font: inherit; padding: 5px 9px; border-radius: 7px; border: 1px solid #c9beac; background: #faf7f2; cursor: pointer; }}
  .skill-card {{ background: #fff; border: 1px solid #d6ccbc; border-radius: 12px; padding: 12px; margin-bottom: 14px; }}
  .skill-head {{ display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 8px; border-bottom: 1px solid #ece4d7; padding-bottom: 8px; margin-bottom: 10px; }}
  .skill-id {{ font-weight: 800; font-size: 14px; }}
  .skill-name {{ font-size: 12.5px; color: #4a433b; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; font-family: ui-monospace, monospace; }}
  .badge.pass {{ background: #e1f5e7; color: #166534; }}
  .badge.fail {{ background: #fee2e2; color: #991b1b; }}
  .badge.warn {{ background: #fef3c7; color: #92400e; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; align-items: stretch; }}
  .pane {{ border: 1px solid #e3dacb; border-radius: 9px; overflow: hidden; display: flex; flex-direction: column; }}
  .pane-lbl {{ font-size: 11px; font-weight: 700; padding: 5px 8px; background: #f6f1e9; border-bottom: 1px solid #e3dacb; color: #544c43; }}
  .stage {{ flex: 1; min-height: 170px; display: flex; align-items: center; justify-content: center; padding: 10px; }}
  .stage.light {{ background: #f8f5ef; color: #1d4ed8; }}
  .stage.dark {{ background: #141923; color: #93c5fd; }}
  .stage.thumb {{ background: #f8f5ef; color: #1d4ed8; }}
  .stage img.ref {{ max-width: 100%; max-height: 220px; object-fit: contain; }}
  .mono-mask {{ width: 100%; max-width: 320px; aspect-ratio: var(--ar, 2 / 1); background-color: currentColor; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-position: center; mask-position: center; -webkit-mask-size: contain; mask-size: contain; }}
  .thumb-box {{ width: 48px; height: 48px; border-radius: 8px; border: 1px solid #d6ccbc; background: #eef3ff; display: flex; align-items: center; justify-content: center; padding: 3px; }}
  .thumb-box .mono-mask {{ width: 42px; height: 42px; aspect-ratio: auto; }}
  .raw-wrap svg {{ max-width: 100%; max-height: 210px; height: auto; display: block; }}
  .diag {{ margin-top: 8px; font-family: ui-monospace, monospace; font-size: 11.5px; background: #faf7f2; border: 1px solid #e8dfd0; border-radius: 8px; padding: 7px 10px; white-space: pre-wrap; }}
  .pdf-gallery {{ margin-top: 18px; background: #fff; border: 1px solid #d6ccbc; border-radius: 12px; padding: 12px; }}
  .pdf-gallery img {{ width: 100%; border: 1px solid #e3dacb; border-radius: 8px; margin-top: 8px; }}
  #error-banner {{ display: none; background: #fee2e2; color: #991b1b; padding: 10px 14px; border-radius: 8px; margin-bottom: 12px; font-family: ui-monospace, monospace; font-size: 12px; white-space: pre-wrap; }}
</style>
</head>
<body>
  <div id="error-banner"></div>
  <div class="topbar">
    <h1>{safe_title}</h1>
    <div class="controls">
      <label>Preset: <select id="presetSel"></select></label>
      <label><input type="checkbox" id="rawToggle" /> Raw SVG</label>
      <button id="downloadJsonBtn" type="button">Download Skills JSON</button>
    </div>
  </div>
  <div id="root">Loading Kohei 3D kinematics engine…</div>
  <div id="pdfGallery"></div>

  <script id="kohei-payload" type="application/json">{data_json}</script>
  <script type="module">
    const payload = JSON.parse(document.getElementById('kohei-payload').textContent);
    globalThis.process = globalThis.process || {{ argv: [] }};

    function makeBlobUrl(code) {{
      return URL.createObjectURL(new Blob([code], {{ type: 'text/javascript' }}));
    }}

    function rewriteImports(src, map) {{
      let out = src;
      for (const [spec, url] of Object.entries(map)) {{
        out = out.split("'" + spec + "'").join("'" + url + "'");
        out = out.split('"' + spec + '"').join('"' + url + '"');
      }}
      return out;
    }}

    const nodeShimCode = `
      const vfiles = (globalThis.__koheiVirtualFiles = globalThis.__koheiVirtualFiles || {{}});
      export default {{
        existsSync: (p) => Object.prototype.hasOwnProperty.call(vfiles, p),
        readFileSync: (p) => vfiles[p] || '',
        readdirSync: () => [],
        statSync: () => ({{ isDirectory: () => false }}),
        dirname: (p) => String(p || '').split('/').slice(0, -1).join('/') || '.',
        basename: (p) => String(p || '').split('/').pop() || '',
        extname: (p) => {{ const b = String(p || '').split('/').pop() || ''; const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i) : ''; }},
        relative: (_a, b) => String(b || ''),
        resolve: (...a) => a.filter(Boolean).join('/'),
        join: (...a) => a.filter(Boolean).join('/'),
      }};
      export const fileURLToPath = () => '/virtual/validate.mjs';
      export const loadProjectAssets = () => ({{}});
    `;

    async function loadEngine() {{
      const shimUrl = makeBlobUrl(nodeShimCode);
      const skelUrl = makeBlobUrl(payload.modules.skeleton);
      const appUrl = makeBlobUrl(rewriteImports(payload.modules.apparatus, {{
        '../engine/skeleton.mjs': skelUrl,
      }}));
      const arrowsUrl = makeBlobUrl(rewriteImports(payload.modules.arrows, {{
        './skeleton.mjs': skelUrl,
      }}));
      const kinUrl = makeBlobUrl(rewriteImports(payload.modules.kinematics, {{
        './skeleton.mjs': skelUrl,
        '../library/apparatus.mjs': appUrl,
      }}));
      const resolveUrl = makeBlobUrl(rewriteImports(payload.modules.resolve, {{
        './kinematics.mjs': kinUrl,
        './skeleton.mjs': skelUrl,
        '../library/apparatus.mjs': appUrl,
      }}));
      const renderUrl = makeBlobUrl(rewriteImports(payload.modules.renderer, {{
        './skeleton.mjs': skelUrl,
        '../library/apparatus.mjs': appUrl,
        './arrows.mjs': arrowsUrl,
        './kinematics.mjs': kinUrl,
      }}));
      const valUrl = makeBlobUrl(rewriteImports(payload.modules.validate, {{
        'node:fs': shimUrl,
        'node:path': shimUrl,
        'node:url': shimUrl,
        './render-cli.mjs': shimUrl,
        './skeleton.mjs': skelUrl,
        './resolve.mjs': resolveUrl,
        './renderer.mjs': renderUrl,
      }}));

      const [resolveMod, renderMod, valMod] = await Promise.all([
        import(resolveUrl),
        import(renderUrl),
        import(valUrl),
      ]);
      return {{ ...resolveMod, ...renderMod, ...valMod }};
    }}

    function svgToDataUri(svg) {{
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }}

    function renderAll(engine) {{
      const presetKey = document.getElementById('presetSel').value;
      const showRaw = document.getElementById('rawToggle').checked;
      const styleConfig = engine.applyStylePreset(payload.styleConfig, presetKey);
      const root = document.getElementById('root');
      root.innerHTML = '';

      for (const rawSkill of payload.skills) {{
        const card = document.createElement('div');
        card.className = 'skill-card';
        try {{
          const resolved = engine.resolveSkillSpec(rawSkill, {{
            families: payload.families,
            poses: payload.poses,
            styleConfig,
          }});
          const rendered = engine.renderSkillSvg(resolved, styleConfig);
          globalThis.__koheiVirtualFiles['/virtual/output/' + resolved.id + '.svg'] = rendered.svg;
          const catalogIndex = new Map([[rawSkill.id, rawSkill]]);
          const val = engine.validateSkill(rawSkill, {{
            families: payload.families,
            poses: payload.poses,
            styleConfig,
            catalogIndex,
            outDir: '/virtual/output',
          }});
          const maskErrors = engine.validateMonoMaskSvg(rendered.svg) || [];
          const allErrors = [...new Set([...val.errors, ...maskErrors])];
          const allWarnings = [...val.warnings];
          const statusCls = allErrors.length > 0 ? 'fail' : (allWarnings.length > 0 ? 'warn' : 'pass');
          const statusTxt = allErrors.length > 0 ? 'FAIL' : 'PASS';
          const ar = `${{rendered.viewBox.width}} / ${{rendered.viewBox.height}}`;
          const uri = svgToDataUri(rendered.svg);
          const isMultiColor = styleConfig.maskCompatible === false;
          const refUri = payload.refImages[rawSkill.id] || null;
          const kb = (new Blob([rendered.svg]).size / 1000).toFixed(1);
          const renderSlot = (dark = false, thumb = false) => {{
            if (isMultiColor) {{
              const inner = `<img class="ref" src="${{uri}}" alt="${{rawSkill.id}}" style="${{thumb ? 'width:42px;height:42px;object-fit:contain' : 'max-width:100%;max-height:210px;object-fit:contain'}}" />`;
              return dark ? `<div style="background:#F5F2EB;border-radius:6px;padding:6px;display:flex;align-items:center;justify-content:center">${{inner}}</div>` : inner;
            }}
            return `<div class="mono-mask" style="--ar:${{ar}};-webkit-mask-image:url('${{uri}}');mask-image:url('${{uri}}')"></div>`;
          }};

          card.innerHTML = `
            <div class="skill-head">
              <div>
                <span class="skill-id">${{rawSkill.id}}</span>
                <span class="skill-name"> — ${{rawSkill.nameEn || ''}}</span>
              </div>
              <div>
                <span class="badge ${{statusCls}}">${{statusTxt}} · err:${{allErrors.length}} warn:${{allWarnings.length}} · IK:${{val.maxIkErr.toFixed(4)}} · ${{val.phases}}f · ${{kb}} KB</span>
              </div>
            </div>
            <div class="grid">
              ${{refUri ? `<div class="pane"><div class="pane-lbl">Original CoP Reference</div><div class="stage light"><img class="ref" src="${{refUri}}" alt="${{rawSkill.id}}" /></div></div>` : ''}}
              <div class="pane">
                <div class="pane-lbl">New ${{isMultiColor ? 'Multi-Color' : 'Style A3'}} — Light ${{showRaw ? '(Raw)' : (isMultiColor ? '(SVG)' : '(.kh-mono-mask)')}}</div>
                <div class="stage light">${{showRaw ? `<div class="raw-wrap">${{rendered.svg}}</div>` : renderSlot(false, false)}}</div>
              </div>
              <div class="pane">
                <div class="pane-lbl">New ${{isMultiColor ? 'Multi-Color' : 'Style A3'}} — Dark ${{showRaw ? '(Raw)' : (isMultiColor ? '(Paper Backing)' : '(.kh-mono-mask)')}}</div>
                <div class="stage dark">${{showRaw ? `<div class="raw-wrap">${{rendered.svg}}</div>` : renderSlot(true, false)}}</div>
              </div>
              <div class="pane">
                <div class="pane-lbl">48px Card Thumb</div>
                <div class="stage thumb"><div class="thumb-box">${{renderSlot(false, true)}}</div></div>
              </div>
            </div>
            ${{(allErrors.length + allWarnings.length) > 0 ? `<div class="diag">${{[...allErrors.map(e => 'ERROR: ' + e), ...allWarnings.map(w => 'WARN : ' + w)].join('\\n')}}</div>` : ''}}
          `;
        }} catch (err) {{
          card.innerHTML = `<div class="skill-head"><span class="skill-id">${{rawSkill.id || '(unnamed)'}}</span><span class="badge fail">RENDER ERROR</span></div><div class="diag">${{err?.stack || err}}</div>`;
        }}
        root.appendChild(card);
      }}
    }}

    (async () => {{
      try {{
        const engine = await loadEngine();
        const presetSel = document.getElementById('presetSel');
        const presets = Object.keys(payload.styleConfig.presets || {{}});
        const defPreset = payload.styleConfig.preset || payload.styleConfig.activePreset || presets[0] || 'precision-blueprint';
        for (const k of presets) {{
          const opt = document.createElement('option');
          opt.value = k;
          opt.textContent = k;
          if (k === defPreset) opt.selected = true;
          presetSel.appendChild(opt);
        }}
        presetSel.addEventListener('change', () => renderAll(engine));
        document.getElementById('rawToggle').addEventListener('change', () => renderAll(engine));
        document.getElementById('downloadJsonBtn').addEventListener('click', () => {{
          const blob = new Blob([JSON.stringify(payload.skills, null, 2)], {{ type: 'application/json' }});
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'kohei-skills-preview.json';
          a.click();
        }});
        renderAll(engine);

        if (payload.refPdfPages && payload.refPdfPages.length > 0) {{
          const gal = document.getElementById('pdfGallery');
          gal.className = 'pdf-gallery';
          gal.innerHTML = '<strong>Uploaded Reference PDF Pages</strong>' +
            payload.refPdfPages.map((u, i) => `<img src="${{u}}" alt="Ref page ${{i + 1}}" />`).join('');
        }}
      }} catch (err) {{
        const banner = document.getElementById('error-banner');
        banner.style.display = 'block';
        banner.textContent = 'Engine load error:\\n' + (err?.stack || err);
      }}
    }})();
  </script>
</body>
</html>
"""
    Path(out_html).write_text(doc, encoding="utf-8")
    return str(Path(out_html).resolve())
