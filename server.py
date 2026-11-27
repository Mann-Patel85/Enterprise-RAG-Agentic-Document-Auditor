import sys
import os
import shutil
import threading
from contextlib import asynccontextmanager
from typing import List
from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

# Ensure UTF-8 output on Windows
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

from src.config import init_settings, LLM_MODEL, EMBED_MODEL
from src.indexer import build_or_load_hierarchical_index
from src.retriever import get_auto_merging_query_engine
from src.auditor import DocumentAuditor, AUDIT_CHECKLIST, extract_sources
from src.report import save_markdown_report, REPORT_PATH

DATA_DIR = "./data"
STORAGE_DIR = "./storage"

# Global instances
global_state = {
    "index": None,
    "storage_context": None,
    "query_engine": None,
    "auditor": None,
    "audit_results": {},  # domain -> latest audit result
}
# Guards engine (re)initialisation; requests run in a thread pool
engine_lock = threading.Lock()


def _load_engine(force_reload: bool = False):
    init_settings()
    index, storage_context = build_or_load_hierarchical_index(
        data_dir=DATA_DIR,
        storage_dir=STORAGE_DIR,
        force_reload=force_reload,
    )
    query_engine = get_auto_merging_query_engine(index, storage_context)
    global_state.update(
        index=index,
        storage_context=storage_context,
        query_engine=query_engine,
        auditor=DocumentAuditor(query_engine),
    )


def get_engine():
    with engine_lock:
        if global_state["query_engine"] is None:
            _load_engine()
    return global_state["auditor"], global_state["query_engine"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        print("⚡ Initializing Enterprise Auditor Engine on startup...")
        get_engine()
        print("✅ Enterprise Auditor Engine ready.")
    except Exception as e:
        print(f"⚠️ Engine startup deferred or error: {e}")
    yield


app = FastAPI(title="Enterprise RAG Agentic Document Auditor", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class QueryRequest(BaseModel):
    query: str


class AuditDomainRequest(BaseModel):
    domain: str
    query: str


def _list_pdfs() -> List[str]:
    if not os.path.isdir(DATA_DIR):
        return []
    return sorted(f for f in os.listdir(DATA_DIR) if f.lower().endswith(".pdf"))


def _index_stats() -> dict:
    """Counts pages and nodes from the loaded index (None if not loaded)."""
    index, storage_context = global_state["index"], global_state["storage_context"]
    if index is None or storage_context is None:
        return {"pages_count": None, "nodes_count": None, "leaf_nodes_count": None}
    docs = storage_context.docstore.docs.values()
    pages = {(d.metadata.get("file_name"), d.metadata.get("page_label")) for d in docs}
    return {
        "pages_count": len(pages),
        "nodes_count": len(storage_context.docstore.docs),
        "leaf_nodes_count": len(index.index_struct.nodes_dict),
    }


def _save_report():
    """Writes the report from the latest result for each domain, in checklist order."""
    results = global_state["audit_results"]
    ordered = [results[c["domain"]] for c in AUDIT_CHECKLIST if c["domain"] in results]
    ordered += [r for d, r in results.items() if d not in {c["domain"] for c in AUDIT_CHECKLIST}]
    if ordered:
        save_markdown_report(ordered, REPORT_PATH)


# Endpoints that call the LLM or touch disk are plain `def`, so FastAPI runs them in a
# thread pool instead of blocking the event loop (and every other request) for the
# length of a Gemini call.

@app.get("/")
def root():
    return FileResponse("static/index.html")


@app.get("/api/status")
def get_status():
    return {
        "status": "online",
        "llm_model": LLM_MODEL,
        "embedding_model": EMBED_MODEL,
        "retrieval_strategy": "AutoMergingRetriever (3-Tier Hierarchy)",
        "documents_count": len(_list_pdfs()),
        "indexed": os.path.exists(os.path.join(STORAGE_DIR, "docstore.json")),
        "engine_ready": global_state["query_engine"] is not None,
        **_index_stats(),
    }


@app.get("/api/documents")
def get_documents():
    return [
        {"name": fname, "size": os.path.getsize(os.path.join(DATA_DIR, fname))}
        for fname in _list_pdfs()
    ]


@app.get("/api/audit-checklist")
def get_checklist():
    return AUDIT_CHECKLIST


@app.post("/api/audit")
def run_domain_audit(req: AuditDomainRequest):
    try:
        auditor, _ = get_engine()
        result = auditor.audit_clause(req.domain, req.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    global_state["audit_results"][req.domain] = result
    _save_report()
    return result


@app.post("/api/query")
def execute_query(req: QueryRequest):
    if not req.query.strip():
        raise HTTPException(status_code=400, detail="Query must not be empty.")
    try:
        _, query_engine = get_engine()
        response = query_engine.query(req.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    return {"response": str(response), "sources": extract_sources(response, preview_chars=260)}


@app.post("/api/upload")
def upload_files(files: List[UploadFile] = File(...)):
    os.makedirs(DATA_DIR, exist_ok=True)
    uploaded, rejected = [], []
    for file in files:
        # Keep only the base name so a crafted filename can't write outside DATA_DIR
        name = os.path.basename((file.filename or "").replace("\\", "/"))
        if not name.lower().endswith(".pdf") or name.startswith("."):
            rejected.append(file.filename)
            continue
        with open(os.path.join(DATA_DIR, name), "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        uploaded.append(name)
    return {"uploaded": uploaded, "rejected": rejected}


@app.post("/api/reindex")
def reindex_documents():
    try:
        with engine_lock:
            _load_engine(force_reload=True)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    # Findings came from the old index; start the next report fresh
    global_state["audit_results"] = {}
    return {"status": "success", "message": "Index rebuilt successfully", **_index_stats()}


@app.get("/api/report")
def get_report():
    if os.path.exists(REPORT_PATH):
        with open(REPORT_PATH, "r", encoding="utf-8") as f:
            return {"markdown": f.read()}
    return {"markdown": None}


# Mount static files directory
os.makedirs("static", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=True)
