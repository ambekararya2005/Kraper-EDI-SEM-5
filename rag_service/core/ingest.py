"""
PDF Ingestion & FAISS Index Creation

This script processes all PDFs in the data/pdfs directory,
chunks them, creates embeddings, and builds a FAISS vector store.

Run this ONCE before starting the RAG service:
    python core/ingest.py
"""

import logging
import sys
from pathlib import Path

# Add parent directory to path for imports
sys.path.append(str(Path(__file__).parent.parent))

from config.log import configure_logging

configure_logging()

from langchain_community.document_loaders import PyPDFLoader
from langchain_community.embeddings import FastEmbedEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_text_splitters import RecursiveCharacterTextSplitter

from config.settings import settings

logger = logging.getLogger("ingest")

# Configuration
PDF_DIR = settings.PDF_DIRECTORY
FAISS_INDEX_PATH = settings.FAISS_INDEX_PATH
EMBEDDING_MODEL = settings.EMBEDDING_MODEL
CHUNK_SIZE = settings.CHUNK_SIZE
CHUNK_OVERLAP = settings.CHUNK_OVERLAP


def load_pdfs(directory):
    """
    Load all PDF files from the specified directory

    Args:
        directory (Path): Path to PDF directory

    Returns:
        list: List of LangChain Document objects
    """
    logger.info("Loading PDFs from: %s", directory)

    pdf_files = list(Path(directory).glob('*.pdf'))

    if not pdf_files:
        raise ValueError(f"No PDF files found in {directory}")

    logger.info("Found %d PDF files", len(pdf_files))

    all_documents = []

    for pdf_path in pdf_files:
        try:
            loader = PyPDFLoader(str(pdf_path))
            documents = loader.load()

            # Add metadata
            for doc in documents:
                doc.metadata['source'] = pdf_path.name

            all_documents.extend(documents)
            logger.info("Loaded %s (%d pages)", pdf_path.name, len(documents))

        except Exception as e:
            logger.error("Error loading %s: %s", pdf_path.name, e)
            continue

    logger.info("Total pages loaded: %d", len(all_documents))
    return all_documents


def chunk_documents(documents, chunk_size=1000, chunk_overlap=200):
    """
    Split documents into smaller chunks for better retrieval

    Args:
        documents (list): List of Document objects
        chunk_size (int): Target size of each chunk
        chunk_overlap (int): Overlap between chunks

    Returns:
        list: List of chunked Document objects
    """
    logger.info("Chunking documents (size=%d, overlap=%d)", chunk_size, chunk_overlap)

    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        length_function=len,
        separators=["\n\n", "\n", ". ", " ", ""]
    )

    chunks = text_splitter.split_documents(documents)

    logger.info("Created %d chunks", len(chunks))
    return chunks


def create_faiss_index(chunks, embedding_model, index_path):
    """
    Create FAISS vector store from document chunks

    Args:
        chunks (list): List of Document chunks
        embedding_model (str): Name of the fastembed-supported embedding model
        index_path (Path): Path to save the FAISS index
    """
    logger.info("Creating embeddings with model: %s (this may take several minutes)", embedding_model)

    # Initialize embeddings (ONNX via fastembed, no GPU required)
    embeddings = FastEmbedEmbeddings(model_name=embedding_model)

    # Create FAISS index
    logger.info("Building FAISS index")
    vectorstore = FAISS.from_documents(chunks, embeddings)

    # Save to disk
    logger.info("Saving index to: %s", index_path)
    Path(index_path).mkdir(parents=True, exist_ok=True)
    vectorstore.save_local(str(index_path))

    logger.info("FAISS index created and saved")
    return vectorstore


def main():
    """
    Main ingestion pipeline
    """
    logger.info("PDF ingestion & FAISS index creation")

    try:
        # Step 1: Load PDFs
        documents = load_pdfs(PDF_DIR)

        # Step 2: Chunk documents
        chunks = chunk_documents(documents, CHUNK_SIZE, CHUNK_OVERLAP)

        # Step 3: Create FAISS index
        create_faiss_index(chunks, EMBEDDING_MODEL, FAISS_INDEX_PATH)

        logger.info(
            "Ingestion complete: %d pages, %d chunks, index at %s. Start the server with: python app.py",
            len(documents), len(chunks), FAISS_INDEX_PATH,
        )

    except Exception as e:
        logger.error("Ingestion failed: %s", e)
        sys.exit(1)


if __name__ == "__main__":
    main()
