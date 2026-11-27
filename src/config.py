import os
from dotenv import load_dotenv
from llama_index.core import Settings
from google.genai import types
from llama_index.llms.google_genai import GoogleGenAI
from llama_index.embeddings.fastembed import FastEmbedEmbedding

# Disable symlinks warning on Windows for huggingface
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

load_dotenv()

# Override with GEMINI_MODEL in .env when Google retires a model
LLM_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
EMBED_MODEL = "BAAI/bge-small-en-v1.5"
LLM_TIMEOUT_MS = 90_000

def init_settings():
    """Configure global LLM and Embedding models for LlamaIndex."""
    api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError(
            "Missing Google Gemini API key. Please ensure GOOGLE_API_KEY or GEMINI_API_KEY is set in your .env file."
        )

    # Fast Gemini Flash model for compliance audits
    # Cap each call (ms) so a stalled request fails with an error instead of hanging forever
    Settings.llm = GoogleGenAI(
        model=LLM_MODEL,
        api_key=api_key,
        http_options=types.HttpOptions(timeout=LLM_TIMEOUT_MS),
    )
    
    # Ultra-fast, zero-rate-limit local ONNX embedding engine (BAAI/bge-small-en-v1.5)
    Settings.embed_model = FastEmbedEmbedding(
        model_name=EMBED_MODEL,
        cache_dir="./storage/embeddings_cache"
    )
    
    return Settings
