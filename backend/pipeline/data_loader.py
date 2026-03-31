"""
Data loader — downloads sample .npz files and imports frames + ground-truth masks.
"""
import os
import sys
import datetime
import numpy as np
import requests
from PIL import Image

# Inline DB imports to avoid circular issues when called from router
IMAGES_URL = "https://github.com/DivyanshuTak/Ultrasoud_Unet_Segmentation/raw/refs/heads/main/images.npz"
MASKS_URL = "https://github.com/DivyanshuTak/Ultrasoud_Unet_Segmentation/raw/refs/heads/main/masks.npz"

MAX_SAMPLE_IMAGES = 6  # Only import scans 1-6
MAX_SAMPLE_MASKS = 6   # Only import masks 1-6 to align with images

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
SCANS_DIR = os.path.join(DATA_DIR, "scans")
MASKS_DIR = os.path.join(DATA_DIR, "masks")
NPZ_DIR = os.path.join(DATA_DIR, "npz_cache")


def _download_if_missing(url: str, dest: str):
    """Download a file if it doesn't already exist."""
    if os.path.exists(dest):
        print(f"[data_loader] Already cached: {dest}")
        return
    print(f"[data_loader] Downloading {url} ...")
    resp = requests.get(url, stream=True, timeout=120)
    resp.raise_for_status()
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "wb") as f:
        for chunk in resp.iter_content(chunk_size=8192):
            f.write(chunk)
    print(f"[data_loader] Saved → {dest}")


def download_and_import(db) -> tuple[int, int]:
    """
    1. Download images.npz and masks.npz from GitHub (if not cached).
    2. Extract individual frames as PNGs into /data/scans/.
    3. Extract ground-truth masks as PNGs into /data/masks/.
    4. Create DB rows for each.

    Returns (images_imported, masks_imported).
    """
    # Add backend dir to sys.path for cross-package import
    backend_dir = os.path.join(os.path.dirname(__file__), "..")
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    from app.models import ScanImage, Mask

    os.makedirs(SCANS_DIR, exist_ok=True)
    os.makedirs(MASKS_DIR, exist_ok=True)
    os.makedirs(NPZ_DIR, exist_ok=True)

    images_npz_path = os.path.join(NPZ_DIR, "images.npz")
    masks_npz_path = os.path.join(NPZ_DIR, "masks.npz")

    _download_if_missing(IMAGES_URL, images_npz_path)
    _download_if_missing(MASKS_URL, masks_npz_path)

    all_images = np.load(images_npz_path)["images"]
    all_masks = np.load(masks_npz_path)["masks"]

    import_image_count = min(len(all_images), MAX_SAMPLE_IMAGES)
    import_mask_count = min(len(all_masks), MAX_SAMPLE_MASKS)

    # Clean up top-bar artifact (matches original code: zero out top 25 rows)
    for i in range(import_image_count):
        all_images[i, 0:25] = all_images[i, 0, 0]

    img_count = 0
    mask_count = 0

    for idx in range(import_image_count):
        scan_filename = f"scan_{idx:04d}.png"
        scan_path = os.path.join(SCANS_DIR, scan_filename)

        # Skip if already imported
        existing = db.query(ScanImage).filter(ScanImage.filename == scan_filename).first()
        if existing:
            continue

        # Save scan image as PNG
        arr = np.squeeze(all_images[idx]).astype(np.float32)
        if arr.max() <= 1.0:
            arr = arr * 255
        pil_img = Image.fromarray(arr.astype(np.uint8))
        if pil_img.mode != "L":
            pil_img = pil_img.convert("L")
        pil_img.save(scan_path)

        scan = ScanImage(
            filename=scan_filename,
            storage_path=scan_path,
            width=pil_img.width,
            height=pil_img.height,
        )
        db.add(scan)
        db.flush()  # get scan.id before creating mask
        img_count += 1

        # Save ground-truth mask as PNG
        if idx < import_mask_count:
            gt = (all_masks[idx] > 0).astype(np.uint8) * 255
            gt = np.squeeze(gt)
            ts = datetime.datetime.utcnow().strftime("%Y%m%d_%H%M%S_%f")
            mask_filename = f"{scan.id}__ground_truth__{ts}.png"
            mask_path = os.path.join(MASKS_DIR, mask_filename)
            Image.fromarray(gt).save(mask_path)

            mask = Mask(
                scan_image_id=scan.id,
                mask_path=mask_path,
                source="ground_truth",
            )
            db.add(mask)
            mask_count += 1

    db.commit()
    print(f"[data_loader] Imported {img_count} scans, {mask_count} ground-truth masks.")
    return img_count, mask_count
