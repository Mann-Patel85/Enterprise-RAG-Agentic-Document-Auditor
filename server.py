import sys
import os
import shutil
from typing import List, Optional
from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware

# Ensure UTF-8 output on Windows
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

from src.config import init_settings
from src.indexer import build_or_load_hierarchical_index
from src.retriever import get_auto_merging_query_engine
from src.auditor import DocumentAuditor, AUDIT_CHECKLIST

app = FastAPI(title="Enterprise RAG Agentic Document Auditor", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global instances
global_state = {
    "index": None,
    "storage_context": None,
    "query_engine": None,
    "auditor": None
}

def get_engine():
    if global_state["query_engine"] is None:
        init_settings()
        index, storage_context = build_or_load_hierarchical_index(
            data_dir="./data",
            storage_dir="./storage"
        )
        query_engine = get_auto_merging_query_engine(index, storage_context)
        auditor = DocumentAuditor(query_engine)
        
        global_state["index"] = index
        global_state["storage_context"] = storage_context
        global_state["query_engine"] = query_engine
        global_state["auditor"] = auditor
    return global_state["auditor"], global_state["query_engine"]

class QueryRequest(BaseModel):
    query: str

class AuditDomainRequest(BaseModel):
    domain: str
    query: str

@app.on_event("startup")
async def startup_event():
    try:
        print("⚡ Initializing Enterprise Auditor Engine on startup...")
        get_engine()
        print("✅ Enterprise Auditor Engine ready.")
    except Exception as e:
        print(f"⚠️ Engine startup deferred or error: {e}")

@app.get("/")
async def root():
    return FileResponse("static/index.html")

@app.get("/api/status")
async def get_status():
    doc_count = 0
    if os.path.exists("./data"):
        doc_count = len([f for f in os.listdir("./data") if f.lower().endswith(".pdf")])
    return {
        "status": "online",
        "llm_model": "gemini-2.5-flash",
        "embedding_model": "gemini-embedding-001",
        "retrieval_strategy": "AutoMergingRetriever (3-Tier Hierarchy)",
        "documents_count": doc_count,
        "indexed": os.path.exists("./storage")
    }

@app.get("/api/documents")
async def get_documents():
    data_dir = "./data"
    if not os.path.exists(data_dir):
        return []
    
    docs = []
    for fname in os.listdir(data_dir):
        if fname.lower().endswith(".pdf"):
            fpath = os.path.join(data_dir, fname)
            stat = os.stat(fpath)
            docs.append({
                "name": fname,
                "size": stat.st_size,
                "path": fpath
            })
    return docs

@app.get("/api/audit-checklist")
async def get_checklist():
    return AUDIT_CHECKLIST

@app.post("/api/audit")
async def run_domain_audit(req: AuditDomainRequest):
    try:
        auditor, _ = get_engine()
        result = auditor.audit_clause(req.domain, req.query)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/query")
async def execute_query(req: QueryRequest):
    try:
        _, query_engine = get_engine()
        response = query_engine.query(req.query)
        
        sources = []
        if hasattr(response, "source_nodes"):
            for node in response.source_nodes:
                sources.append({
                    "score": getattr(node, "score", None),
                    "file_name": node.node.metadata.get("file_name", "Unknown"),
                    "page_label": node.node.metadata.get("page_label", "N/A"),
                    "preview": node.node.get_content()[:260] + "..."
                })
        
        return {
            "response": str(response),
            "sources": sources
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/upload")
async def upload_files(files: List[UploadFile] = File(...)):
    os.makedirs("./data", exist_ok=True)
    uploaded = []
    for file in files:
        file_path = os.path.join("./data", file.filename)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        uploaded.append(file.filename)
    return {"uploaded": uploaded}

@app.post("/api/reindex")
async def reindex_documents():
    try:
        init_settings()
        index, storage_context = build_or_load_hierarchical_index(
            data_dir="./data",
            storage_dir="./storage",
            force_reload=True
        )
        query_engine = get_auto_merging_query_engine(index, storage_context)
        auditor = DocumentAuditor(query_engine)
        
        global_state["index"] = index
        global_state["storage_context"] = storage_context
        global_state["query_engine"] = query_engine
        global_state["auditor"] = auditor
        
        return {"status": "success", "message": "Index rebuilt successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/report")
async def get_report():
    report_path = "AUDIT_REPORT.md"
    if os.path.exists(report_path):
        with open(report_path, "r", encoding="utf-8") as f:
            content = f.read()
        return {"markdown": content}
    return {"markdown": None}

# Mount static files directory
os.makedirs("static", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=True)
