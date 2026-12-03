"""Pack the public site for Cloudflare Workers static upload (owner 2026-12-03: free subdomain instead of sslip.io).
Usage: python3 build_pages.py https://flashmuz.eframe-app.workers.dev out.zip -> Compute > Workers & Pages > flashmuz > upload."""
import sys, zipfile, os
HERE = os.path.dirname(os.path.abspath(__file__))
OLD = "https://flashmuz.eframe-app.workers.dev"
base, out = sys.argv[1].rstrip("/"), sys.argv[2]
fix = lambda t: t.replace(OLD, base)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("index.html", fix(open(os.path.join(HERE, "index.html"), encoding="utf-8").read()))
    z.writestr("llms.txt", fix(open(os.path.join(HERE, "llms.txt"), encoding="utf-8").read()))
    z.writestr("robots.txt", f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n")
    z.writestr("sitemap.xml", f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{base}/</loc></url><url><loc>{base}/llms.txt</loc></url></urlset>')
    z.writestr("_headers", "/llms.txt\n  Content-Type: text/markdown; charset=utf-8\n")
    for f in os.listdir(HERE):   # IndexNow key file (<hex>.txt): Yandex and Bing learn about the site without an account
        if len(f) == 36 and f.endswith(".txt"): z.write(os.path.join(HERE, f), f)
    for f in os.listdir(os.path.join(HERE, "img")):
        z.write(os.path.join(HERE, "img", f), f"site/img/{f}")
print(out)
