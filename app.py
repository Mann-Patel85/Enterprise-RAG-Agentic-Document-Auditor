import os
from dotenv import load_dotenv
from llama_index.core import SimpleDirectoryReader
from llama_index.readers.file import PDFReader

load_dotenv()
def loads_data():
    pdf_parser = PDFReader()
    extractor = {".pdf": pdf_parser}
    read = SimpleDirectoryReader("./data", file_extractor=extractor).load_data()
    print(f"Success! Extracted {len(read)} total pages.")
    
    print(read[0].text[:1500])
if __name__ == "__main__":
    loads_data()