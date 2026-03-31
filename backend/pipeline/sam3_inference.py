"""
SAM3 inference pipeline — refactored from sam3simplified.py.
Runs on MPS (Apple Silicon) or CPU.
"""
import os
import sys
import datetime
import numpy as np
import cv2
import torch
from PIL import Image

# Lazy-loaded globals
_model = None
_processor = None
_device = None

PRIOR_BOX = [65, 88, 200, 232]
TEXT_PROMPT = "spleen ,organ, spleen organ, spleen organ in ultrasound, dark oval region ,hypoechoic mass"

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
MASKS_DIR = os.path.join(DATA_DIR, "masks")


def _get_device():
    """Select best available device: MPS (Apple Silicon) > CUDA > CPU."""
    if torch.backends.mps.is_available():
        return "mps"
    elif torch.cuda.is_available():
        return "cuda"
    return "cpu"


def _load_model():
    """Lazy-load SAM3 model and processor (only on first call)."""
    global _model, _processor, _device

    if _model is not None:
        return

    from huggingface_hub import login
    hf_token = os.environ.get("HF_TOKEN")
    if hf_token:
        login(token=hf_token)

    from transformers import Sam3Model, Sam3Processor

    _device = _get_device()
    print(f"[SAM3] Loading model on device: {_device}")

    _model = Sam3Model.from_pretrained("facebook/sam3").to(_device)
    _processor = Sam3Processor.from_pretrained("facebook/sam3")
    print("[SAM3] Model loaded ✅")


def predict(img_array: np.ndarray, box: list = None, text_prompt: str = None) -> np.ndarray:
    """
    Run SAM3 inference on a numpy image array.

    Args:
        img_array:    2D or 3D numpy array (grayscale ultrasound)
        box:          [x1, y1, x2, y2] bounding box prompt (default: PRIOR_BOX)
        text_prompt:  text hint for the model (default: spleen-related)

    Returns:
        Boolean numpy mask (H, W) — True where object is detected.
    """
    _load_model()

    if box is None:
        box = PRIOR_BOX
    if text_prompt is None:
        text_prompt = TEXT_PROMPT

    # Convert to PIL RGB
    arr = np.squeeze(img_array).astype(np.float32)
    if arr.max() <= 1.0:
        arr = arr * 255
    pil_img = Image.fromarray(arr.astype(np.uint8)).convert("RGB")

    inp = _processor(
        images=pil_img,
        text=text_prompt,
        input_boxes=[[box]],
        input_boxes_labels=[[1]],
        return_tensors="pt",
    ).to(_device)

    with torch.no_grad():
        out = _model(**inp)

    res = _processor.post_process_instance_segmentation(
        out,
        threshold=0.5,
        mask_threshold=0.5,
        target_sizes=inp.get("original_sizes").tolist(),
    )[0]

    # Handle no-mask edge case
    if len(res["masks"]) == 0:
        return np.zeros(img_array.shape[:2], dtype=bool)

    best = np.array(res["masks"][0].cpu()).astype(np.uint8)

    # Morphological cleanup: close holes + keep largest connected component
    best = cv2.morphologyEx(best, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8), iterations=2)
    n, lbl, stats, _ = cv2.connectedComponentsWithStats(best, 8)

    if n <= 1:
        return best.astype(bool)

    return (lbl == (1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(bool)


def predict_and_save(scan_id: int, scan_path: str, db, box: list[int] | None = None):
    """
    Run SAM3 on a saved scan image, save the PNG to disk, and persist a Mask row to the DB.
    Returns the created Mask row.
    """
    from app.models import Mask

    # Load image
    pil_img = Image.open(scan_path).convert("L")
    img_array = np.array(pil_img)

    # Run inference
    mask_bool = predict(img_array, box=box)

    # Save mask PNG
    os.makedirs(MASKS_DIR, exist_ok=True)
    ts = datetime.datetime.utcnow().strftime("%Y%m%d_%H%M%S_%f")
    mask_filename = f"{scan_id}__sam3_auto__{ts}.png"
    mask_path = os.path.join(MASKS_DIR, mask_filename)

    mask_img = Image.fromarray((mask_bool.astype(np.uint8) * 255))
    mask_img.save(mask_path)

    # Store in DB
    mask = Mask(
        scan_image_id=scan_id,
        mask_path=mask_path,
        source="sam3_auto",
    )
    db.add(mask)
    db.commit()
    db.refresh(mask)
    print(f"[SAM3] Mask saved: {mask_filename}")
    return mask
