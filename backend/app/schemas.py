"""
Pydantic schemas for API request / response shapes.
"""
import datetime
from typing import Optional, List
from pydantic import BaseModel, conlist

BoxCoords = conlist(int, min_length=4, max_length=4)


# ---------- Mask ----------
class MaskOut(BaseModel):
    id: int
    scan_image_id: int
    mask_path: str
    source: str  # "ground_truth" | "sam3_auto" | "human_edit"
    dice_score: Optional[float] = None
    label: Optional[str] = None
    created_at: datetime.datetime

    class Config:
        from_attributes = True


# ---------- Scan Image ----------
class ScanImageOut(BaseModel):
    id: int
    filename: str
    width: Optional[int] = None
    height: Optional[int] = None
    created_at: datetime.datetime
    mask_count: int = 0
    masks: List[MaskOut] = []
    custom_box: Optional[BoxCoords] = None

    class Config:
        from_attributes = True


class ScanImageBrief(BaseModel):
    """Lightweight version for gallery listing (no full mask objects)."""
    id: int
    filename: str
    width: Optional[int] = None
    height: Optional[int] = None
    created_at: datetime.datetime
    ground_truth_count: int = 0
    sam3_auto_count: int = 0
    human_edit_count: int = 0
    custom_box: Optional[BoxCoords] = None

    class Config:
        from_attributes = True


class UploadResponse(BaseModel):
    scan: ScanImageOut
    message: str


class IngestResponse(BaseModel):
    images_imported: int
    masks_imported: int
    message: str


class CustomBoxUpdate(BaseModel):
    box: Optional[BoxCoords] = None


class CustomBoxStatus(BaseModel):
    scan_id: int
    custom_box: Optional[BoxCoords] = None


class Sam3GenerateRequest(BaseModel):
    use_custom_box: bool = False
    box: Optional[BoxCoords] = None


class MaskLabelUpdate(BaseModel):
    label: Optional[str] = None


class DeleteScansRequest(BaseModel):
    """Payload for deleting scans; omit ids to delete everything."""
    ids: Optional[List[int]] = None


class DeleteScansResponse(BaseModel):
    deleted_ids: List[int]
    message: str
