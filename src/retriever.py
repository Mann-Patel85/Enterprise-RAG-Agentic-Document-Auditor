from llama_index.core.retrievers import AutoMergingRetriever
from llama_index.core.query_engine import RetrieverQueryEngine
from llama_index.core import StorageContext, VectorStoreIndex

def get_auto_merging_query_engine(
    index: VectorStoreIndex,
    storage_context: StorageContext,
    similarity_top_k: int = 12,
    simple_ratio_thresh: float = 0.5
) -> RetrieverQueryEngine:
    """
    Creates an AutoMergingRetriever and wraps it in a query engine.
    
    Args:
        index: VectorStoreIndex containing leaf nodes.
        storage_context: StorageContext with the docstore containing parent/child nodes.
        similarity_top_k: Initial number of leaf nodes to retrieve.
        simple_ratio_thresh: Ratio of children retrieved required to trigger parent node replacement.
    """
    base_retriever = index.as_retriever(similarity_top_k=similarity_top_k)
    
    retriever = AutoMergingRetriever(
        base_retriever,
        storage_context=storage_context,
        simple_ratio_thresh=simple_ratio_thresh,
        verbose=False
    )
    
    query_engine = RetrieverQueryEngine.from_args(
        retriever=retriever
    )
    
    return query_engine
