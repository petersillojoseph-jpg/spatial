"""Write a relative-path gallery that also opens directly from disk."""
from pathlib import Path
folder = Path(__file__).resolve().parents[1] / "screenshots"
with (folder / "index.html").open("w") as f:
    f.write("""<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Workspace stills</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#151719;color:#eee;font:15px -apple-system,system-ui,sans-serif}
header{display:flex;align-items:baseline;justify-content:space-between;gap:1em;margin:4vw 4vw 2vw;flex-wrap:wrap}
h1{font-size:clamp(24px,3vw,38px);letter-spacing:-.03em;font-weight:520;margin:0}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:2vw;margin:0 4vw 4vw}
a{color:inherit;text-decoration:none;padding-bottom:15px}
img{width:100%;height:auto;border-radius:7px;display:block;margin-bottom:13px}
a:hover img,a:focus img{outline:2px solid #bcebd6}
span{color:#acb4b1;font-variant-numeric:tabular-nums;margin-right:14px}
</style>
<header><h1>Workspace stills</h1><span>32 PNGs &nbsp;·&nbsp; 2560 × 1440</span></header>
<main>
""")
    for file in sorted(folder.glob("*.png")):
        n, title = file.stem.split("-", 1)
        title = title.replace("-", " ").capitalize().replace("Quick actions", "Quick Actions")
        f.write(f'<a href="{file.name}"><img loading="lazy" width="2560" height="1440" src="{file.name}" alt="{title}"><span>{n}</span>{title}</a>\n')
    f.write("</main></html>\n")
