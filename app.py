import os
from dotenv import load_dotenv
from llama_index.core import SimpleDirectoryReader, Settings
from llama_index.readers.file import PDFReader
from llama_index.core.node_parser import HierarchicalNodeParser, get_leaf_nodes
from llama_index.llms.google_genai import GoogleGenAI
from llama_index.embeddings.google_genai import GoogleGenAIEmbedding

load_dotenv()
def loads_data():
    
    Settings.llm = GoogleGenAI(model = "gemini-2.5-flash")
    Settings.embed_model = GoogleGenAIEmbedding(model_name="models/text-embedding-004")
    
    pdf_parser = PDFReader()
    extractor = {".pdf": pdf_parser}
    read = SimpleDirectoryReader("./data", file_extractor=extractor).load_data()
    print(f"Success! Extracted {len(read)} total pages.")
    
    node_parser = HierarchicalNodeParser.from_defaults(chunk_sizes=[2048, 512, 128])
    print("Chopping documents into a hierarchical tree...")
    nodes = node_parser.get_nodes_from_documents(read)
    leaf_nodes = get_leaf_nodes(nodes)
    print(f"Success! Created {len(nodes)} total nodes and {len(leaf_nodes)} searchable leaf nodes.")
    
    print(read[0].text[:1500])
if __name__ == "__main__":
    loads_data()