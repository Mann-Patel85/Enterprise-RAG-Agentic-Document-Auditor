import sys
import os

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
from llama_index.core import (
    SimpleDirectoryReader,
    StorageContext,
    VectorStoreIndex,
    load_index_from_storage,
)
from llama_index.readers.file import PDFReader
from llama_index.core.node_parser import HierarchicalNodeParser, get_leaf_nodes
from llama_index.core.storage.docstore import SimpleDocumentStore

def build_or_load_hierarchical_index(
    data_dir: str = "./data", 
    storage_dir: str = "./storage", 
    force_reload: bool = False
):
    """
    Builds a 3-tier hierarchical index (2048 -> 512 -> 128) or loads existing index from storage.
    
    Returns:
        index: VectorStoreIndex containing leaf nodes
        storage_context: StorageContext containing all hierarchy nodes in docstore
    """
    # Check for the persisted docstore, not just the folder: the embedding model's
    # cache also lives under storage_dir, so the folder can exist without an index.
    index_exists = os.path.exists(os.path.join(storage_dir, "docstore.json"))
    if index_exists and not force_reload:
        print(f"🔄 Loading existing hierarchical index and docstore from '{storage_dir}'...")
        storage_context = StorageContext.from_defaults(persist_dir=storage_dir)
        index = load_index_from_storage(storage_context)
        print("✅ Index loaded successfully from disk.")
        return index, storage_context

    print(f"📂 Ingesting PDF documents from '{data_dir}'...")
    if not os.path.isdir(data_dir) or not any(
        f.lower().endswith(".pdf") for f in os.listdir(data_dir)
    ):
        raise FileNotFoundError(f"No PDF files found in '{data_dir}'. Add at least one PDF to index.")
    pdf_parser = PDFReader()
    extractor = {".pdf": pdf_parser}
    reader = SimpleDirectoryReader(data_dir, file_extractor=extractor, required_exts=[".pdf"])
    documents = reader.load_data()
    print(f"📄 Loaded {len(documents)} document pages.")

    print("🌳 Constructing Hierarchical Node Tree (2048 -> 512 -> 128 tokens)...")
    node_parser = HierarchicalNodeParser.from_defaults(chunk_sizes=[2048, 512, 128])
    nodes = node_parser.get_nodes_from_documents(documents)
    leaf_nodes = get_leaf_nodes(nodes)
    print(f"✨ Parsed {len(nodes)} total nodes ({len(leaf_nodes)} searchable leaf nodes).")

    # Document store must contain all nodes so AutoMergingRetriever can look up parent chunks
    docstore = SimpleDocumentStore()
    docstore.add_documents(nodes)

    storage_context = StorageContext.from_defaults(docstore=docstore)
    
    print("⚡ Building VectorStoreIndex for leaf nodes (local embeddings)...")
    index = VectorStoreIndex(leaf_nodes, storage_context=storage_context, show_progress=True)

    # Persist storage context (docstore, vector store, index_store)
    os.makedirs(storage_dir, exist_ok=True)
    storage_context.persist(persist_dir=storage_dir)
    print(f"💾 Hierarchical index persisted to '{storage_dir}'.")

    return index, storage_context
