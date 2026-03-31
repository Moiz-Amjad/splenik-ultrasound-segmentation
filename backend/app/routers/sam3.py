"""
/sam3 router — device info and on-demand mask generation.
"""
import os
import sys

import torch
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas

router = APIRouter()


def _get_device_name() -> str:
    """Detect best available compute device: MPS > CUDA > CPU."""
    if torch.backends.mps.is_available():
        return "mps"
    elif torch.cuda.is_available():
        return "cuda"
    return "cpu"


@router.get("/device")
def device_info():
    """Return the compute device that SAM3 will use (no model load required)."""
    device = _get_device_name()
    labels = {"mps": "Apple MPS (Metal)", "cuda": "NVIDIA CUDA", "cpu": "CPU"}
    return {
        "device": device,
        "label": labels.get(device, device),
    }


def _validate_box(box: list[int], width: int, height: int) -> list[int]:
    x1, y1, x2, y2 = [int(v) for v in box]
    x1 = max(0, min(width - 1, x1))
    y1 = max(0, min(height - 1, y1))
    x2 = max(0, min(width - 1, x2))
    y2 = max(0, min(height - 1, y2))
    if x2 <= x1 or y2 <= y1:
        raise HTTPException(400, "Box must have positive width and height")
    return [x1, y1, x2, y2]


@router.post("/generate/{scan_id}", response_model=schemas.MaskOut)
def generate_mask(
    scan_id: int,
    payload: schemas.Sam3GenerateRequest | None = None,
    db: Session = Depends(get_db),
):
    """Run SAM3 inference on a scan and save the resulting mask."""
    scan = db.query(models.ScanImage).filter(models.ScanImage.id == scan_id).first()
    if not scan:
        raise HTTPException(404, "Scan not found")

    if not scan.storage_path or not os.path.exists(scan.storage_path):
        raise HTTPException(404, "Scan image file not found on disk")

    # Import pipeline (cross-package)
    backend_dir = os.path.join(os.path.dirname(__file__), "..", "..")
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    from pipeline.sam3_inference import predict_and_save

    selected_box = None
    if payload and payload.box:
        if not scan.width or not scan.height:
            raise HTTPException(400, "Scan dimensions unavailable for box validation")
        selected_box = _validate_box(payload.box, scan.width, scan.height)
    elif payload and payload.use_custom_box:
        meta = scan.metadata_json or {}
        stored = meta.get("custom_box") if isinstance(meta, dict) else None
        if not stored:
            raise HTTPException(400, "No custom box saved for this scan")
        selected_box = stored

    # Run inference (synchronous — frontend waits for completion)
    mask_row = predict_and_save(scan.id, scan.storage_path, db, box=selected_box)
    return schemas.MaskOut.model_validate(mask_row)
