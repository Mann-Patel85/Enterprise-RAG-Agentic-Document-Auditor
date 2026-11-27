import sys

# Ensure UTF-8 output on Windows consoles
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")

from src.config import init_settings
from src.indexer import build_or_load_hierarchical_index
from src.retriever import get_auto_merging_query_engine
from src.auditor import DocumentAuditor
from src.report import save_markdown_report, REPORT_PATH

def main():
    print("=" * 70)
    print(" 🏛️  ENTERPRISE RAG: AGENTIC DOCUMENT AUDITOR")
    print("    Hierarchical Auto-Merging RAG & Multi-Domain Compliance Engine")
    print("=" * 70)

    # 1. Initialize Settings
    init_settings()

    # 2. Build or Load Index
    index, storage_context = build_or_load_hierarchical_index(
        data_dir="./data",
        storage_dir="./storage"
    )

    # 3. Create Auto-Merging Query Engine
    query_engine = get_auto_merging_query_engine(index, storage_context)

    # 4. Initialize Document Auditor
    auditor = DocumentAuditor(query_engine)

    # 5. Run Automated Enterprise Audit
    print("\n🚀 Executing Automated Compliance & Legal Audit across documents...\n")
    audit_results = auditor.run_full_audit()

    # 6. Generate Markdown Report
    save_markdown_report(audit_results, REPORT_PATH)
    print(f"\n📊 Audit report successfully generated and saved to: {REPORT_PATH}")

    # 7. Print Summary
    print("\n" + "=" * 70)
    print(" ✅ Audit Complete!")
    print(" Check AUDIT_REPORT.md for full findings, risk assessments & citations.")
    print("=" * 70)

if __name__ == "__main__":
    main()