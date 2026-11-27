# Enterprise RAG Agentic Document Auditor

An AI auditor for contracts and policy documents. Put PDFs in `data/` and it reviews them against a legal and compliance checklist, rates the risk in each area, and writes an audit report with page-level citations. You can also ask your own questions about the documents.

It uses retrieval-augmented generation (RAG) with LlamaIndex: documents are split into a three-level chunk hierarchy, searched with a local embedding model, and answered by Google Gemini.

## What it audits

| Domain | What it checks |
|---|---|
| Liability & Indemnification | Liability caps, exclusions, indemnity obligations |
| Data Privacy & AI Model Training | Whether customer data trains AI models, retention, security |
| Termination & Notice Period | Termination for convenience and for cause, cure periods, transition duties |
| Governing Law & Dispute Resolution | Governing law, jurisdiction, arbitration or courts, escalation steps |

Each finding includes a summary, a risk level (LOW / MEDIUM / HIGH / CRITICAL), the key clauses as evidence, recommendations, and the source file and page of each cited passage.

## How it works

1. **Ingest:** PDFs in `data/` are loaded page by page.
2. **Chunk:** each page is split into 2048-, 512- and 128-token chunks, with each small chunk linked to its parent.
3. **Embed:** only the 128-token chunks are embedded, using `BAAI/bge-small-en-v1.5`. It runs locally through FastEmbed, so indexing needs no API calls.
4. **Retrieve:** a question pulls the 12 best-matching small chunks. When at least half of a parent's children match, the parent replaces them (LlamaIndex's `AutoMergingRetriever`), so the model sees precise matches with enough surrounding context.
5. **Answer:** Gemini writes the finding from the retrieved text.

The index is saved to `storage/` and reused on later runs.

## Requirements

- Python 3.11
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/)

## Setup

```bash
git clone https://github.com/Mann-Patel85/Enterprise-RAG-Agentic-Document-Auditor.git
cd Enterprise-RAG-Agentic-Document-Auditor

python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your-api-key-here
# Optional: change the model if Google retires the default
# GEMINI_MODEL=gemini-3.8-flash
```

`GOOGLE_API_KEY` also works in place of `GEMINI_API_KEY`.

## Usage

### Web app

```bash
python server.py
```

Open http://127.0.0.1:8000. The page has four tabs:

- **Compliance Audit:** run one domain at a time, or all four with **Run Full Audit**
- **Clause Inspector:** ask questions and see the source passages for each answer
- **Repository & PDFs:** upload PDFs and rebuild the index
- **Full Audit Report:** view, copy or print the latest report

### Command line

```bash
python app.py
```

Runs the full audit and writes `AUDIT_REPORT.md`.

### First run

The first run downloads the embedding model and builds the index, which takes a few minutes. Later runs load the saved index from `storage/`.

### Adding documents

Uploaded PDFs are not searchable until the index is rebuilt. Click **Rebuild Index** in the web app, or delete `storage/` and run again.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/api/status` | Models in use, document, page and chunk counts |
| GET | `/api/documents` | PDFs in `data/` |
| GET | `/api/audit-checklist` | The four audit domains and their prompts |
| POST | `/api/audit` | Audit one domain: `{"domain": "...", "query": "..."}` |
| POST | `/api/query` | Ask a question: `{"query": "..."}` |
| POST | `/api/upload` | Upload PDFs (multipart field `files`) |
| POST | `/api/reindex` | Rebuild the index from `data/` |
| GET | `/api/report` | The latest `AUDIT_REPORT.md` |

Interactive API docs are at http://127.0.0.1:8000/docs while the server is running.

## Project structure

```
├── app.py              # Command-line entry point: full audit to AUDIT_REPORT.md
├── server.py           # FastAPI server for the web app and API
├── requirements.txt
├── data/               # PDFs to audit
├── src/
│   ├── config.py       # Gemini and embedding model settings
│   ├── indexer.py      # PDF loading, hierarchical chunking, index build/load
│   ├── retriever.py    # Auto-merging retriever and query engine
│   ├── auditor.py      # Audit checklist, prompts, risk level and citation extraction
│   └── report.py       # Markdown report generation
└── static/             # Web frontend (HTML, CSS, JavaScript)
```

## Configuration

| Setting | Where | Default |
|---|---|---|
| Gemini model | `GEMINI_MODEL` in `.env` | `gemini-3.8-flash` |
| Gemini request timeout | `LLM_TIMEOUT_MS` in `src/config.py` | 90 seconds |
| Chunk sizes | `src/indexer.py` | 2048 / 512 / 128 tokens |
| Chunks retrieved per question | `similarity_top_k` in `src/retriever.py` | 12 |
| Parent-merge threshold | `simple_ratio_thresh` in `src/retriever.py` | 0.5 |

## Troubleshooting

- **`404 ... model is no longer available`:** Google has retired the model. Set `GEMINI_MODEL` in `.env` to a current one.
- **`503 ... high demand`:** Gemini is temporarily overloaded. Try again later, or switch to another model with `GEMINI_MODEL`.
- **`No PDF files found in './data'`:** add at least one PDF to `data/`.
- **Answers ignore a new PDF:** rebuild the index (see [Adding documents](#adding-documents)).

## Limitations

- The server has no authentication and allows requests from any origin. Run it locally and don't expose it to the internet.
- Findings are generated by an LLM and can be wrong or incomplete. Check them against the cited clauses; they are not legal advice.
