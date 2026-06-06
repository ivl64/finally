# FinAlly Frontend

Next.js 15 + TypeScript, Tailwind dark theme, built as a **static export** (`output: 'export'` → `out/`) and served by the FastAPI backend on the same origin.

## Scripts

```bash
npm run dev     # dev server (default :3000)
npm run build   # static export to out/
npm test        # vitest unit tests
```

## API origin

All API + SSE calls use `API_BASE` (`src/lib/config.ts`), which defaults to `''` (same-origin). In production FastAPI serves both `out/` and `/api/*`, so no proxy or CORS is needed.

**Dev:** the Next dev proxy buffers SSE streams, so point the frontend straight at the backend instead:

```bash
# terminal 1 — backend (simulator + mock LLM)
cd ../backend && MASSIVE_API_KEY="" LLM_MOCK=true uv run uvicorn app.main:app --port 8000

# terminal 2 — frontend, hitting the backend directly
NEXT_PUBLIC_API_BASE=http://localhost:8000 npm run dev
```

(Requires the backend to allow the dev origin via CORS. The simplest full-stack check is to `npm run build`, copy `out/` to `backend/static/`, and load everything from `:8000` — the exact production path.)
