# syntax=docker/dockerfile:1

# Stage 1 — build the Next.js static export
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2 — Python runtime serving FastAPI + static frontend
FROM python:3.12-slim AS runtime
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /app/backend

# Install dependencies first for better layer caching
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --no-dev --frozen --no-install-project

# Copy backend source
COPY backend/ ./

# Install the project itself now that source is present
RUN uv sync --no-dev --frozen

# Copy the built frontend export into the static directory FastAPI serves
COPY --from=frontend-builder /app/frontend/out ./static

EXPOSE 8000

# DB_PATH points at the volume-mounted directory; backend creates the SQLite file there
ENV DB_PATH=/app/db/finally.db

# WORKDIR remains /app/backend so `app.main:app` resolves and uv uses backend/pyproject.toml
CMD ["uv", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
