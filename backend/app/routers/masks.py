"""
/masks router — list, serve, and save masks for a scan.
"""
import os
import datetime
from typing import List

from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models, schemas

router = APIRouter()

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")
MASKS_DIR = os.path.join(DATA_DIR, "masks")


@router.get("/{scan_id}", response_model=List[schemas.MaskOut])
def list_masks(scan_id: int, db: Session = Depends(get_db)):
    """Return all masks for a scan, ordered by creation time."""
    scan = db.query(models.ScanImage).filter(models.ScanImage.id == scan_id).first()
    if not scan:
        raise HTTPException(404, "Scan not found")
    masks = (
        db.query(models.Mask)
        .filter(models.Mask.scan_image_id == scan_id)
        .order_by(models.Mask.created_at.desc())
        .all()
    )
    return [schemas.MaskOut.model_validate(m) for m in masks]


@router.post("/{scan_id}", response_model=schemas.MaskOut)
async def save_mask(
    scan_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Save a human-edited mask from the canvas drawing tool."""
    scan = db.query(models.ScanImage).filter(models.ScanImage.id == scan_id).first()
    if not scan:
        raise HTTPException(404, "Scan not found")

    os.makedirs(MASKS_DIR, exist_ok=True)
    ts = datetime.datetime.utcnow().strftime("%Y%m%d_%H%M%S_%f")
    mask_filename = f"{scan_id}__human_edit__{ts}.png"
    mask_path = os.path.join(MASKS_DIR, mask_filename)

    contents = await file.read()
    with open(mask_path, "wb") as f:
        f.write(contents)

    mask = models.Mask(
        scan_image_id=scan_id,
        mask_path=mask_path,
        source="human_edit",
    )
    db.add(mask)
    db.commit()
    db.refresh(mask)

    return schemas.MaskOut.model_validate(mask)


@router.put("/{mask_id}", response_model=schemas.MaskOut)
async def update_mask(
    mask_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Overwrite an existing mask file (e.g. editing a human_edit mask)."""
    mask = db.query(models.Mask).filter(models.Mask.id == mask_id).first()
    if not mask:
        raise HTTPException(404, "Mask not found")

    # Overwrite the file on disk
    contents = await file.read()
    with open(mask.mask_path, "wb") as f:
        f.write(contents)

    # Update timestamp and mark as human-edited
    mask.created_at = datetime.datetime.utcnow()
    mask.source = "human_edit"
    db.commit()
    db.refresh(mask)

    return schemas.MaskOut.model_validate(mask)


@router.delete("/{mask_id}")
def delete_mask(mask_id: int, db: Session = Depends(get_db)):
    """Delete a mask (file + DB row)."""
    mask = db.query(models.Mask).filter(models.Mask.id == mask_id).first()
    if not mask:
        raise HTTPException(404, "Mask not found")
    if mask.source == "ground_truth":
        raise HTTPException(400, "Ground-truth masks cannot be deleted")

    # Remove file from disk
    if os.path.exists(mask.mask_path):
        os.remove(mask.mask_path)

    db.delete(mask)
    db.commit()
    return {"detail": f"Mask {mask_id} deleted"}


@router.patch("/{mask_id}/label", response_model=schemas.MaskOut)
def rename_mask(mask_id: int, payload: schemas.MaskLabelUpdate, db: Session = Depends(get_db)):
    """Rename a mask (stores a friendly label)."""
    mask = db.query(models.Mask).filter(models.Mask.id == mask_id).first()
    if not mask:
        raise HTTPException(404, "Mask not found")

    new_label = None
    if payload.label:
        stripped = payload.label.strip()
        if stripped:
            new_label = stripped[:120]

    mask.label = new_label
    db.commit()
    db.refresh(mask)
    return schemas.MaskOut.model_validate(mask)
