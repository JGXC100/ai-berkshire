#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$DIR/backend"
FRONTEND_DIR="$DIR/frontend"
VENV="$BACKEND_DIR/.venv"
MODE="${1:-dev}"

if [[ ! -d "$VENV" ]]; then
  echo "创建 Python 虚拟环境并安装 FastAPI/Uvicorn..."
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q --upgrade pip
  "$VENV/bin/pip" install -q -r "$BACKEND_DIR/requirements.txt"
fi

if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "安装前端依赖..."
  (cd "$FRONTEND_DIR" && npm install)
fi

if [[ "$MODE" == "prod" ]]; then
  echo "构建前端静态产物..."
  (cd "$FRONTEND_DIR" && npm run build)
  echo "启动单进程生产服务：http://127.0.0.1:8000"
  cd "$DIR"
  exec "$VENV/bin/uvicorn" backend.main:app --host 127.0.0.1 --port 8000
fi

echo "启动 FastAPI (http://127.0.0.1:8000) 与 Vite (http://127.0.0.1:5173)..."
cleanup() {
  kill 0 2>/dev/null || true
}
trap cleanup EXIT INT TERM

(cd "$DIR" && "$VENV/bin/uvicorn" backend.main:app --host 127.0.0.1 --port 8000 --reload) &
(cd "$FRONTEND_DIR" && npm run dev -- --host 127.0.0.1 --port 5173) &
wait
