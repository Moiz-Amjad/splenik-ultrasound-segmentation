"""
/images router — list, serve, upload, and ingest ultrasound scans.
"""
import os
import sys
import datetime
import shutil
from typing import List, Optional

import numpy as np
from PIL import Image
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Body
from sqlalchemy.orm import Session, selectinload
from sqlalchemy import func

from ..database import get_db
from .. import models, schemas

router = APIRouter()

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")
SCANS_DIR = os.path.join(DATA_DIR, "scans")
MASKS_DIR = os.path.join(DATA_DIR, "masks")


def _mask_counts(db: Session, scan_id: int) -> dict:
    """Return per-source mask counts for a scan, keyed for ScanImageBrief."""
    rows = (
        db.query(models.Mask.source, func.count(models.Mask.id))
        .filter(models.Mask.scan_image_id == scan_id)
        .group_by(models.Mask.source)
        .all()
    )
    counts = {"ground_truth_count": 0, "sam3_auto_count": 0, "human_edit_count": 0}
    key_map = {"ground_truth": "ground_truth_count", "sam3_auto": "sam3_auto_count", "human_edit": "human_edit_count"}
    for source, cnt in rows:
        if source in key_map:
            counts[key_map[source]] = cnt
    return counts


def _get_custom_box(scan: models.ScanImage):
    meta = scan.metadata_json or {}
    box = meta.get("custom_box") if isinstance(meta, dict) else None
    if isinstance(box, list) and len(box) == 4:
        try:
            return [int(v) for v in box]
        except (TypeError, ValueError):
            return None
    return None


def _safe_remove(path: Optional[str]):
    if path and os.path.exists(path):
        try:
            os.remove(path)
        except OSError:
            pass


def _purge_scans(db: Session, scans: List[models.ScanImage]) -> List[int]:
    deleted_ids: List[int] = []
    for scan in scans:
        deleted_ids.append(scan.id)
        _safe_remove(scan.storage_path)
        for mask in scan.masks:
            _safe_remove(mask.mask_path)
        db.delete(scan)
    return deleted_ids


@router.get("/", response_model=List[schemas.ScanImageBrief])
def list_images(db: Session = Depends(get_db)):
    """Return all scans with per-source mask counts."""
    scans = db.query(models.ScanImage).order_by(models.ScanImage.created_at.desc()).all()
    result = []
    for s in scans:
        counts = _mask_counts(db, s.id)
        result.append(schemas.ScanImageBrief(
            id=s.id,
            filename=s.filename,
            width=s.width,
            height=s.height,
            created_at=s.created_at,
            custom_box=_get_custom_box(s),
            **counts,
        ))
    return result


@router.get("/{scan_id}", response_model=schemas.ScanImageOut)
def get_image(scan_id: int, db: Session = Depends(get_db)):
    """Return scan + all its masks."""
    scan = db.query(models.ScanImage).filter(models.ScanImage.id == scan_id).first()
    if not scan:
        raise HTTPException(404, "Scan not found")
    mask_objs = db.query(models.Mask).filter(models.Mask.scan_image_id == scan_id).all()
    return schemas.ScanImageOut(
        id=scan.id,
        filename=scan.filename,
        width=scan.width,
        height=scan.height,
        created_at=scan.created_at,
        mask_count=len(mask_objs),
        masks=[schemas.MaskOut.model_validate(m) for m in mask_objs],
        custom_box=_get_custom_box(scan),
    )


@router.post("/upload", response_model=schemas.UploadResponse)
def upload_image(
    file: UploadFile = File(...),
    mask_file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    """Upload a single ultrasound image (and optional mask) → save to disk + DB."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, "File must be an image (PNG/JPEG)")

    os.makedirs(SCANS_DIR, exist_ok=True)
    ts = datetime.datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    safe_name = file.filename.replace(" ", "_") if file.filename else "upload.png"
    dest_name = f"{ts}__{safe_name}"
    dest_path = os.path.join(SCANS_DIR, dest_name)

    with open(dest_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # Read dimensions
    with Image.open(dest_path) as img:
        w, h = img.size

    scan = models.ScanImage(
        filename=dest_name,
        storage_path=dest_path,
        width=w,
        height=h,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    # If mask is provided, save it as ground_truth
    mask_out_list = []
    if mask_file and mask_file.filename:
        os.makedirs(MASKS_DIR, exist_ok=True)
        mask_safe = mask_file.filename.replace(" ", "_")
        mask_dest_name = f"{ts}__gt_{mask_safe}"
        mask_dest_path = os.path.join(MASKS_DIR, mask_dest_name)
        
        with open(mask_dest_path, "wb") as f:
            shutil.copyfileobj(mask_file.file, f)
            
        gt_mask = models.Mask(
            scan_image_id=scan.id,
            mask_path=mask_dest_path,
            source="ground_truth",
        )
        db.add(gt_mask)
        db.commit()
        db.refresh(gt_mask)
        mask_out_list.append(gt_mask)

    return schemas.UploadResponse(
        scan=schemas.ScanImageOut(
            id=scan.id,
            filename=scan.filename,
            width=scan.width,
            height=scan.height,
            created_at=scan.created_at,
            mask_count=len(mask_out_list),
            masks=[
                schemas.MaskOut(
                    id=m.id,
                    scan_image_id=m.scan_image_id,
                    mask_path=m.mask_path,
                    source=m.source,
                    dice_score=m.dice_score,
                    created_at=m.created_at,
                )
                for m in mask_out_list
            ],
        ),
        message="Upload complete.",
    )


@router.post("/ingest", response_model=schemas.IngestResponse)
def ingest_npz(db: Session = Depends(get_db)):
    """
    Download sample .npz files (if missing) and import all frames + ground-truth masks.
    """
    # Add backend dir to sys.path for cross-package import
    backend_dir = os.path.join(os.path.dirname(__file__), "..", "..")
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    from pipeline.data_loader import download_and_import
    img_count, mask_count = download_and_import(db)
    return schemas.IngestResponse(
        images_imported=img_count,
        masks_imported=mask_count,
        message=f"Imported {img_count} scans and {mask_count} ground-truth masks.",
    )


def _normalize_box(box: list[int], width: int, height: int) -> list[int]:
    x1, y1, x2, y2 = box
    x1 = max(0, min(width - 1, x1))
    y1 = max(0, min(height - 1, y1))
    x2 = max(0, min(width - 1, x2))
    y2 = max(0, min(height - 1, y2))
    if x2 <= x1 or y2 <= y1:
        raise HTTPException(400, "Box must have positive width and height")
    return [x1, y1, x2, y2]


@router.put("/{scan_id}/custom-box", response_model=schemas.CustomBoxStatus)
def set_custom_box(scan_id: int, payload: schemas.CustomBoxUpdate, db: Session = Depends(get_db)):
    scan = db.query(models.ScanImage).filter(models.ScanImage.id == scan_id).first()
    if not scan:
        raise HTTPException(404, "Scan not found")

    width = scan.width
    height = scan.height
    if (not width or not height) and scan.storage_path and os.path.exists(scan.storage_path):
        from PIL import Image

        img = Image.open(scan.storage_path)
        width, height = img.size
        scan.width = width
        scan.height = height

    if not width or not height:
        raise HTTPException(400, "Scan dimensions unavailable; re-ingest scan")

    metadata = dict(scan.metadata_json or {})

    if payload.box is None:
        metadata.pop("custom_box", None)
    else:
        normalized = _normalize_box(payload.box, width, height)
        metadata["custom_box"] = normalized

    scan.metadata_json = metadata
    db.add(scan)
    db.commit()
    db.refresh(scan)

    return schemas.CustomBoxStatus(
        scan_id=scan.id,
        custom_box=metadata.get("custom_box"),
    )


@router.delete("/{scan_id}", response_model=schemas.DeleteScansResponse)
def delete_image(scan_id: int, db: Session = Depends(get_db)):
    scan = (
        db.query(models.ScanImage)
        .options(selectinload(models.ScanImage.masks))
        .filter(models.ScanImage.id == scan_id)
        .first()
    )
    if not scan:
        raise HTTPException(404, "Scan not found")

    deleted_ids = _purge_scans(db, [scan])
    db.commit()
    return schemas.DeleteScansResponse(
        deleted_ids=deleted_ids,
        message="Deleted 1 scan and its masks.",
    )


@router.delete("/", response_model=schemas.DeleteScansResponse)
def delete_images(
    payload: Optional[schemas.DeleteScansRequest] = Body(default=None),
    db: Session = Depends(get_db),
):
    ids = payload.ids if payload else None
    query = db.query(models.ScanImage).options(selectinload(models.ScanImage.masks))
    if ids:
        scans = query.filter(models.ScanImage.id.in_(ids)).all()
        if not scans:
            raise HTTPException(404, "No matching scans found")
    else:
        scans = query.all()
        if not scans:
            return schemas.DeleteScansResponse(
                deleted_ids=[],
                message="No scans to delete.",
            )

    deleted_ids = _purge_scans(db, scans)
    db.commit()
    scope = "selected" if ids else "all"
    return schemas.DeleteScansResponse(
        deleted_ids=deleted_ids,
        message=f"Deleted {scope} scans and their masks.",
    )
