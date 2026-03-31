"""
/quality router — Calculate metrics like Dice coefficient between masks.
"""
import numpy as np
from PIL import Image
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from .. import models

router = APIRouter()

def _calculate_dice(mask1_path: str, mask2_path: str) -> float:
    # Read images as boolean arrays
    try:
        arr1 = np.array(Image.open(mask1_path).convert("L")) > 127
        arr2 = np.array(Image.open(mask2_path).convert("L")) > 127
        
        # Ensure dimensions match
        if arr1.shape != arr2.shape:
            # If mismatch, resize one to another? Should match since they are for same scan.
            # But just in case:
            pass
        
        inter = (arr1 & arr2).sum()
        dice = 2.0 * inter / (arr1.sum() + arr2.sum() + 1e-8)
        return float(dice)
    except Exception as e:
        raise HTTPException(500, f"Error calculating metrics: {str(e)}")


@router.get("/compare/{scan_id}")
def compare_masks(
    scan_id: int, 
    source1: str = Query(..., description="First mask source, e.g. ground_truth"),
    source2: str = Query(..., description="Second mask source, e.g. sam3_auto"),
    db: Session = Depends(get_db)
):
    """
    Compare two masks for the same scan using the Dice coefficient.
    Finds the latest mask for each source.
    """
    m1 = db.query(models.Mask).filter_by(scan_image_id=scan_id, source=source1).order_by(models.Mask.id.desc()).first()
    if not m1:
        raise HTTPException(404, f"No mask found for source: {source1}")
        
    m2 = db.query(models.Mask).filter_by(scan_image_id=scan_id, source=source2).order_by(models.Mask.id.desc()).first()
    if not m2:
        raise HTTPException(404, f"No mask found for source: {source2}")

    dice = _calculate_dice(m1.mask_path, m2.mask_path)
    
    return {
        "scan_id": scan_id,
        "source1": source1,
        "source2": source2,
        "dice_score": round(dice, 4)
    }
