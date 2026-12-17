
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path

from intelligence.parser import analyze_repository

app = FastAPI(
    title="CodeMaps AI",
    description="Interactive Code Intelligence Platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

BASE_DIR = Path(__file__).resolve().parent
DEMO_REPO = BASE_DIR / "workspace" / "demo"


@app.get("/")
def home():
    return {
        "application": "CodeMaps AI",
        "status": "online",
        "engine": "Code Intelligence Engine"
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "intelligence_engine": "online"
    }


@app.get("/api/graph/demo")
def demo_graph():
    if not DEMO_REPO.exists():
        raise HTTPException(
            status_code=404,
            detail="Demo repository not found"
        )

    graph = analyze_repository(DEMO_REPO)
    findings = scan()

    ranks = {"LOW": 1, "MEDIUM": 2, "HIGH": 3}

    for node in graph["nodes"]:
        matches = [
            f for f in findings
            if f["path"] == node.get("path")
            and (
                node["type"] == "file"
                or (
                    node.get("line", 0) <= f["line"]
                    <= node.get("end_line", 0)
                )
            )
        ]

        if matches:
            node["severity"] = max(
                matches,
                key=lambda f: ranks.get(f["severity"], 0)
            )["severity"]

    graph["stats"]["vulnerabilities"] = len(findings)
    return graph

@app.get("/api/source")
def get_source(path: str):
    root = DEMO_REPO.resolve()
    file = (root / path).resolve()

    if not file.is_relative_to(root):
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    if not file.is_file() or file.suffix != ".py":
        raise HTTPException(
            status_code=404,
            detail="Source file not found"
        )

    return {
        "path": path,
        "language": "python",
        "content": file.read_text(
            encoding="utf-8",
            errors="replace"
        )
    }

from pydantic import BaseModel
from security import scan, generate_patch, apply_patch, rollback


class PatchRequest(BaseModel):
    path: str
    line: int
    description: str


class ApplyRequest(BaseModel):
    path: str
    patched: str
    original: str


@app.get("/api/security/scan")
def security_scan():
    return scan()


@app.post("/api/security/patch")
def security_patch(request: PatchRequest):
    try:
        return generate_patch(
            request.path,
            request.line,
            request.description
        )
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/security/apply")
def security_apply(request: ApplyRequest):
    try:
        return apply_patch(
            request.path,
            request.patched,
            request.original
        )
    except Exception as e:
        raise HTTPException(400, str(e))


@app.post("/api/security/rollback")
def security_rollback(path: str):
    try:
        return rollback(path)
    except Exception as e:
        raise HTTPException(400, str(e))
