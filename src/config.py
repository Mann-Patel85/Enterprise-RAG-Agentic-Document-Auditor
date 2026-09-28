import sys
import os
from dotenv import load_dotenv
from llama_index.core import Settings
from llama_index.llms.google_genai import GoogleGenAI
from llama_index.embeddings.fastembed import FastEmbedEmbedding

# Disable symlinks warning on Windows for huggingface
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

load_dotenv()

def init_settings():
    """Configure global LLM and Embedding models for LlamaIndex."""
    api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError(
            "Missing Google Gemini API key. Please ensure GOOGLE_API_KEY or GEMINI_API_KEY is set in your .env file."
        )

    # High-speed, high-reasoning Gemini 2.5 Flash for compliance audits
    Settings.llm = GoogleGenAI(model="gemini-2.5-flash", api_key=api_key)
    
    # Ultra-fast, zero-rate-limit local ONNX embedding engine (BAAI/bge-small-en-v1.5)
    Settings.embed_model = FastEmbedEmbedding(
        model_name="BAAI/bge-small-en-v1.5",
        cache_dir="./storage/embeddings_cache"
    )
    
    return Settings
