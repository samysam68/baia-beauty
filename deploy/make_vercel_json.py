#!/usr/bin/env python3
"""Génère frontend/vercel.json pour le mode « interface sur Vercel + API/base/temps réel sur le VPS ».

Usage :  python deploy/make_vercel_json.py api.mondomaine.com
"""
import json, os, sys

if len(sys.argv) != 2 or '/' in sys.argv[1] or ':' in sys.argv[1]:
    sys.exit('Usage : python deploy/make_vercel_json.py nom-de-domaine-du-vps   (sans https://)')
VPS = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSP_ADMIN = ("default-src 'self'; script-src 'self' https://cdn.onesignal.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
             f"font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self' https://{VPS} wss://{VPS} https://onesignal.com https://*.onesignal.com; "
             "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'")
sec = [{"key": "X-Content-Type-Options", "value": "nosniff"}, {"key": "X-Frame-Options", "value": "DENY"},
       {"key": "Referrer-Policy", "value": "strict-origin-when-cross-origin"}, {"key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=(), payment=(), usb=()"},
       {"key": "Cross-Origin-Opener-Policy", "value": "same-origin"}, {"key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains"},
       {"key": "X-Robots-Tag", "value": "noindex, nofollow, noarchive"}]  # site de test : jamais indexé
cfg = {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "framework": "vite", "buildCommand": "npm run build", "outputDirectory": "dist",
    "rewrites": [
        {"source": "/api/:path*", "destination": f"https://{VPS}/api/:path*"},
        {"source": "/uploads/:path*", "destination": f"https://{VPS}/uploads/:path*"},
        {"source": "/sitemap.xml", "destination": f"https://{VPS}/sitemap.xml"},
        {"source": "/robots.txt", "destination": f"https://{VPS}/robots.txt"},
        {"source": "/(.*)", "destination": "/index.html"},
    ],
    "headers": [
        {"source": "/(.*)", "headers": sec},
        {"source": "/admin(.*)", "headers": [{"key": "Content-Security-Policy", "value": CSP_ADMIN}, {"key": "Cache-Control", "value": "no-store, max-age=0"}]},
    ],
}
open(os.path.join(ROOT, 'frontend', 'vercel.json'), 'w', encoding='utf-8').write(json.dumps(cfg, indent=2) + '\n')
print(f'frontend/vercel.json généré -> API/uploads/sitemap vers https://{VPS}')
print(f'Variable à définir dans Vercel : VITE_REALTIME_ORIGIN=https://{VPS}')
