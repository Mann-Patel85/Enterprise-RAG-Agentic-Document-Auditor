from typing import List, Dict, Any
from llama_index.core.query_engine import RetrieverQueryEngine

AUDIT_CHECKLIST: List[Dict[str, str]] = [
    {
        "domain": "Liability & Indemnification",
        "query": (
            "Analyze the Limitation of Liability and Indemnification clauses. "
            "What are the financial liability caps, exclusions (e.g. gross negligence, willful misconduct, confidentiality breach), "
            "and vendor indemnity obligations? Assign a risk level (LOW / MEDIUM / HIGH) and cite specific sections."
        )
    },
    {
        "domain": "Data Privacy & AI Model Training",
        "query": (
            "Analyze how customer data, personal information, and inputs/outputs are handled. "
            "Does the vendor or service provider use customer data/content to train AI models or machine learning algorithms? "
            "What are the data retention and security measures? Assign a risk level and provide citations."
        )
    },
    {
        "domain": "Termination & Notice Period",
        "query": (
            "What are the conditions and notice periods for Termination for Convenience and Termination for Cause? "
            "What are the cure periods for breach and post-termination transition obligations? "
            "Assign a risk level and provide citations."
        )
    },
    {
        "domain": "Governing Law & Dispute Resolution",
        "query": (
            "What is the governing law, jurisdiction, and dispute resolution mechanism (e.g. arbitration, courts, location)? "
            "Are there mandatory escalation steps before formal litigation? Assign a risk level and provide citations."
        )
    }
]

class DocumentAuditor:
    def __init__(self, query_engine: RetrieverQueryEngine):
        self.query_engine = query_engine

    def audit_clause(self, domain: str, audit_query: str) -> Dict[str, Any]:
        """Runs an audit query against the document repository."""
        prompt = (
            f"You are an expert Enterprise Document & Legal Compliance Auditor.\n"
            f"Perform a strict audit on the topic: '{domain}'.\n"
            f"Audit Instruction: {audit_query}\n\n"
            f"Please structure your response with:\n"
            f"1. **Audit Finding Summary**\n"
            f"2. **Risk Assessment** (LOW / MEDIUM / HIGH / CRITICAL) with justification\n"
            f"3. **Key Clauses & Evidence** (Include direct quotes or references where available)\n"
            f"4. **Auditor Recommendations & Action Items**\n"
        )
        response = self.query_engine.query(prompt)
        
        sources = []
        if hasattr(response, "source_nodes"):
            for node in response.source_nodes:
                sources.append({
                    "score": getattr(node, "score", None),
                    "file_name": node.node.metadata.get("file_name", "Unknown"),
                    "page_label": node.node.metadata.get("page_label", "N/A"),
                    "preview": node.node.get_content()[:200] + "..."
                })

        return {
            "domain": domain,
            "finding": str(response),
            "sources": sources
        }

    def run_full_audit(self) -> List[Dict[str, Any]]:
        """Runs the complete standard enterprise audit checklist."""
        results = []
        for check in AUDIT_CHECKLIST:
            print(f"\n🔍 Auditing Domain: [{check['domain']}]...")
            result = self.audit_clause(check["domain"], check["query"])
            results.append(result)
        return results
