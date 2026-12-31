# ---------- Stage 1: Build React/Vite frontend ----------
FROM node:22-alpine AS frontend-builder

WORKDIR /src/apps/workbench/frontend
COPY apps/workbench/frontend/package.json apps/workbench/frontend/package-lock.json ./
RUN npm ci

COPY apps/workbench/frontend/ ./
RUN npm run build


# ---------- Stage 2: Python runtime serving FastAPI + SPA ----------
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TZ=Asia/Shanghai

# git: required by tools/_catalog.py (git ls-files / git log)
# curl: required by tools/ashare_data.py direct market quote fetch
RUN apt-get update \
    && apt-get install -y --no-install-recommends git curl ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && git config --system --add safe.directory /app \
    && groupadd --gid 1000 app \
    && useradd --uid 1000 --gid 1000 --create-home --shell /usr/sbin/nologin app

WORKDIR /app

COPY apps/workbench/backend/requirements.txt ./apps/workbench/backend/requirements.txt
RUN pip install --no-cache-dir -r ./apps/workbench/backend/requirements.txt

# Copy only runtime repository data & stdlib tool/eval modules.
# Paths mirror the repo root so REPO_ROOT = parents[3] resolves to /app.
COPY .git ./.git
COPY reports ./reports
COPY 投资炼丹 ./投资炼丹
COPY 筛选公司 ./筛选公司
COPY assets ./assets
COPY data ./data
COPY skills ./skills
COPY tools ./tools
COPY evals ./evals
COPY scripts ./scripts
COPY docs ./docs
COPY 实盘记录 ./实盘记录
COPY apps/workbench/backend ./apps/workbench/backend
COPY --from=frontend-builder /src/apps/workbench/frontend/dist ./apps/workbench/frontend/dist

# Persistent writable state dir (AI config + run history + optional finmind_token.txt)
RUN mkdir -p /app/local/workbench_runs && chown -R app:app /app/local

USER app
WORKDIR /app/apps/workbench

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3).read()" || exit 1

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
