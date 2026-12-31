"""FastAPI entrypoint for the local AI Berkshire read-only research workbench."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .repo_data import WorkbenchRepository

app = FastAPI(title="AI Berkshire Workbench API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

repo = WorkbenchRepository()
DIST_DIR = Path(__file__).resolve().parents[1] / "frontend" / "dist"


class MarketCapRequest(BaseModel):
    price: float
    shares: float
    reported: float
    currency: str = "HKD"


class CrossValidateRequest(BaseModel):
    field: str = "revenue"
    values: dict[str, float]
    tolerance_pct: float = 2.0


class ExactCalcRequest(BaseModel):
    expr: str = Field(min_length=1, max_length=200)


class TerminalCalcRequest(BaseModel):
    roic: float = 0.20
    g: float = 0.03
    r: float = 0.10
    company: str = ""
    currency: str = "HKD"
    g_shift: float = 0.0


class AuditVerdictRequest(BaseModel):
    results: list[dict[str, Any]]


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "read_only": True}


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    return repo.overview()


@app.post("/api/catalog/refresh")
def refresh_catalog() -> dict[str, Any]:
    return repo.refresh_catalog()


@app.get("/api/reports")
def list_reports(
    q: str = "",
    bucket: str = "",
    group: str = "",
    rtype: str = "",
    include_drafts: bool = False,
    body_search: bool = False,
    limit: int = Query(40, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> dict[str, Any]:
    return repo.list_reports(
        q=q, bucket=bucket, group=group, rtype=rtype,
        include_drafts=include_drafts, body_search=body_search,
        limit=limit, offset=offset,
    )


@app.get("/api/report")
def get_report(path: str = Query(..., min_length=1)) -> dict[str, Any]:
    try:
        return repo.get_report(path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/tools/market-cap")
def market_cap(req: MarketCapRequest) -> dict[str, Any]:
    try:
        return repo.calc_market_cap(req.price, req.shares, req.reported, req.currency)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/tools/cross-validate")
def cross_validate(req: CrossValidateRequest) -> dict[str, Any]:
    try:
        return repo.calc_cross_validate(req.field, req.values, req.tolerance_pct)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/tools/calc")
def exact_calc(req: ExactCalcRequest) -> dict[str, Any]:
    try:
        return repo.calc_exact(req.expr)
    except ZeroDivisionError as exc:
        raise HTTPException(status_code=400, detail="除数为零") from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/tools/terminal/presets")
def terminal_presets() -> dict[str, Any]:
    return repo.terminal_presets()


@app.post("/api/tools/terminal")
def terminal_calc(req: TerminalCalcRequest) -> dict[str, Any]:
    try:
        return repo.calc_terminal(req.roic, req.g, req.r, req.company, req.currency, req.g_shift)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/tools/audit/extract")
def audit_extract(path: str = Query(...), ratio: float = Query(0.15, gt=0, le=1.0), seed: int = 42) -> dict[str, Any]:
    try:
        return repo.extract_audit_points(path, ratio=ratio, seed=seed)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/tools/audit/verdict")
def audit_verdict(req: AuditVerdictRequest) -> dict[str, Any]:
    try:
        return repo.calc_audit_verdict(req.results)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/screens/buffett")
def buffett_screen(q: str = "", market: str = "", tier: str = "", limit: int = 100, offset: int = 0) -> dict[str, Any]:
    return repo.buffett_screen(q=q, market=market, tier=tier, limit=limit, offset=offset)


@app.get("/api/screens/morningstar")
def morningstar_screen(
    q: str = "",
    sector: str = "",
    moat: str = "",
    min_upside: float | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    return repo.morningstar_screen(q=q, sector=sector, moat=moat, min_upside=min_upside, limit=limit, offset=offset)


@app.get("/api/markets/watchlist")
def watchlist() -> dict[str, Any]:
    return repo.watchlist()


@app.get("/api/markets/quote/ashare/{code}")
def quote_ashare(code: str) -> dict[str, Any]:
    try:
        return repo.quote_ashare(code)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"A 股行情获取失败：{exc}") from exc


@app.get("/api/markets/quote/twstock/{stock_id}")
def quote_twstock(stock_id: str) -> dict[str, Any]:
    try:
        return repo.quote_twstock(stock_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"台股行情获取失败：{exc}") from exc


@app.get("/api/evals/overview")
def evals_overview() -> dict[str, Any]:
    return repo.evals_overview()


# Serve built SPA when running single-process production mode (`vite build`).
if DIST_DIR.is_dir():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(DIST_DIR.resolve())):
            return FileResponse(candidate)
        return FileResponse(DIST_DIR / "index.html")
