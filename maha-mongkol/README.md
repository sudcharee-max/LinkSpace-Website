# MAHA MONGKOL
Browser-based Thai auspicious date finder prototype.

## Deployment
This folder is the Cloudflare Pages project root. Build command: (leave blank). Output directory: /.

## API
Uses the deployed Cloudflare Worker:
https://maha-mongkol-api.sudcharee.workers.dev

MAAU data is retrieved through the Worker. No MAAU API key is required. astrom8 is not configured.

## Notes
This is an initial publishing build. It displays raw JSON returned by the MAAU endpoints; richer result cards, personal analysis, account, membership, payments and PDF export are not included yet.
