# Splenik

Ultrasound spleen segmentation tool. FastAPI + SAM3 on the backend; React editor on the frontend for viewing scans, overlaying masks, and drawing corrections.

![Editor Workspace](assets/editor_workspace.png)

## What it does

- Load ultrasound scans, view masks (ground truth, SAM3 auto, human edits)
- Draw/erase masks and save new ones or overwrite existing
- Draw a custom SAM box to guide SAM3 generation
- Quantify mask accuracy in real-time with Dice score calculations
- Multi-select scans in the gallery and delete with associated masks
- Import a lightweight sample subset (scans 1–6; masks for 1–6) to keep caches small

## Screenshots

### Gallery & Upload
![Gallery and Upload](assets/gallery.png)
*Upload new scans and optional ground truth masks, or import the sample dataset. Browse all ingested scans in the thumbnail grid.*

### Mask Layers
Toggle mask layers independently. Masks are color-coded — green for ground truth, purple for SAM3 auto.

| Ground Truth | SAM3 Auto |
|:---:|:---:|
| ![Ground Truth Mask](assets/ground_truth_overlay.png) | ![SAM3 Auto Mask](assets/sam3_mask.png) |

### Multi-Mask Comparison
![Mask Comparison Overlay](assets/mask_comparison_overlay.png)
*Overlay multiple masks simultaneously to visualize segmentation agreement. The legend shows each combination: GT, SAM3 Auto, and their intersection.*

---

## Requirements
- Node.js 18+
- Python 3.11
- transformers[vision] >= 4.47.0 (tested 5.4.0)
- Hugging Face token with SAM3 access (`HF_TOKEN`)

## Project structure
```
.
├── backend/
│   ├── app/                 # FastAPI app, routers, models
│   ├── pipeline/            # SAM3 data loader + inference helpers
│   ├── data/                # Local scans, masks, cache (.gitignored)
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── public/
│   └── src/                 # React app (components, API client, styles)
└── README.md
```

## Setup
Clone and install deps.
```bash
git clone <your-github-url>/splenik.git
cd splenik
```

### Backend
Create and activate a Python virtual environment, then install dependencies:
```bash
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

### Frontend
```bash
cd frontend && npm install && cd ..
```

## Run
Open two terminals.
```bash
# Terminal 1: backend
cd splenik
source backend/.venv/bin/activate
uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

```bash
# Terminal 2: frontend
cd splenik/frontend
npm start
```
Backend at http://localhost:8000 (proxied to the UI). Frontend at http://localhost:3000.

## Stop
- In each terminal: Ctrl+C
- If backend port 8000 sticks: `lsof -i :8000` then `kill <pid>`
- Deactivate venv: `deactivate`

## Environment
Create `.env` at repo root:
```
HF_TOKEN=hf_your_access_token
```
Optional: `REACT_APP_API_BASE` to point the UI at a remote API.

## Data
- Scans: `backend/data/scans` (gitignored)
- Masks: `backend/data/masks` (gitignored)
- Cache: `backend/data/npz_cache` (delete to force re-ingest)
- Sample import only loads scans 1–6 and masks for 1–6.

## Production build
```bash
cd frontend && npm run build
```
Serve `frontend/build/`. Run FastAPI with a process manager (e.g., `uvicorn --workers 4` or `gunicorn -k uvicorn.workers.UvicornWorker`).

## Troubleshooting
- Port in use: free 8000/3000 via `lsof -i :8000` / `lsof -i :3000`
- SAM3 import errors: ensure `transformers[vision] >= 4.47.0` and `HF_TOKEN` is set
- Missing frontend deps: `cd frontend && npm install`
