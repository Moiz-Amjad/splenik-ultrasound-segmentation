"""
FastAPI application entry point.
"""
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Load .env from project root
load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))

from .database import engine, Base, ensure_schema
from .routers import images, masks, sam3, quality

# Create tables on startup
Base.metadata.create_all(bind=engine)
ensure_schema()

app = FastAPI(
    title="Ekotrope Medical Imaging API",
    description="Ultrasound scan viewer with SAM3 mask generation and editing",
    version="1.0.0",
)

# CORS — allow React dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve scan and mask images as static files
DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
SCANS_DIR = os.path.join(DATA_DIR, "scans")
MASKS_DIR = os.path.join(DATA_DIR, "masks")
os.makedirs(SCANS_DIR, exist_ok=True)
os.makedirs(MASKS_DIR, exist_ok=True)

app.mount("/static/scans", StaticFiles(directory=SCANS_DIR), name="scans")
app.mount("/static/masks", StaticFiles(directory=MASKS_DIR), name="masks")

# Register routers
app.include_router(images.router, prefix="/images", tags=["Images"])
app.include_router(masks.router, prefix="/masks", tags=["Masks"])
app.include_router(sam3.router, prefix="/sam3", tags=["SAM3"])
app.include_router(quality.router, prefix="/quality", tags=["Quality"])


@app.get("/")
def root():
    return {"status": "ok", "message": "Ekotrope Medical Imaging API"}
