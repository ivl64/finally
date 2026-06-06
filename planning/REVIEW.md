# Review Since `HEAD`

## Findings

### Medium: README setup instructions are broken today and partially describe behavior that does not exist yet

- [`README.md:125`](README.md) tells the user to run `cp .env.example .env`, but the repository does not contain `.env.example`, so the documented setup path fails immediately.
- [`README.md:135`](README.md) says "The backend reads `.env` from the project root", but the current code only reads process environment variables directly in [`backend/app/market/factory.py:24`](backend/app/market/factory.py). There is no app entrypoint or dotenv loading code under `backend/app/`.

This section should either be rewritten as target-state documentation, or backed by a committed `.env.example` plus actual dotenv loading.

### Medium: README still overstates what is runnable in the backend today

- [`README.md:15`](README.md) marks the market-data subsystem as complete and includes the SSE factory in that claim.
- [`README.md:86`](README.md) describes `/api/stream/prices` as a built SSE endpoint.
- In the codebase, the HTTP part is only a router factory in [`backend/app/market/stream.py:18`](backend/app/market/stream.py). There is no `FastAPI()` app or `include_router(...)` call anywhere under `backend/app/`, so there is no runnable endpoint exposing that route today.

The README is much more honest than before, but it should still distinguish "router module exists" from "API endpoint is already wired into a running app."

### Low: The plan cleanup removed unresolved design notes without replacing them with decisions

- [`planning/PLAN.md:443`](planning/PLAN.md) now ends at the E2E scenarios; the previous review-notes section was removed.
- The deleted notes covered unresolved contracts that still are not specified elsewhere in the plan: SSE scope, chat-history limits, `portfolio_snapshots` retention, the simulator meaning of "daily change %", and the deterministic `LLM_MOCK` payload shape.

Removing those notes and replacing `planning/REVIEW.md` with a moving review log lowers the planning value of the repo unless those open points are folded back into the main spec.

### Low: The Claude stop hook is broad enough to create constant review-file churn

- [`.claude/settings.json:5`](.claude/settings.json) through [`.claude/settings.json:16`](.claude/settings.json) runs `codex exec "Please review all changes since the last commit and write feedback to planning/REVIEW.md"` on every Claude `Stop` hook.

That means ordinary turns, not just explicit review flows, will keep rewriting `planning/REVIEW.md`. Even if intentional, it is likely to create noisy diffs and make the review file less meaningful over time.

## Notes

- I did not find a correctness issue in the source changes to [`backend/app/market/massive_client.py`](backend/app/market/massive_client.py), [`backend/app/market/stream.py`](backend/app/market/stream.py), or [`backend/tests/market/test_massive.py`](backend/tests/market/test_massive.py). The timestamp fix matches the Massive SDK model (`sip_timestamp` in nanoseconds), and moving `APIRouter(...)` inside `create_stream_router()` avoids duplicate route registration.
- Untracked additions in [`.claude/agents/reviewer.md`](.claude/agents/reviewer.md), [`.claude/agents/change-reviewer.md`](.claude/agents/change-reviewer.md), [`.claude/commands/doc-review.md`](.claude/commands/doc-review.md), and [`.vscode/settings.json`](.vscode/settings.json) look like local workflow/editor setup rather than product code. The untracked [`.DS_Store`](.DS_Store) is just repository noise and should usually be ignored.
- Verification: `UV_CACHE_DIR=/private/tmp/uv-cache uv run pytest -q` in [`backend/`](backend) passes with `73 passed`.
