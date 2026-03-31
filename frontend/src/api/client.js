/**
 * API client — fetch wrappers for the FastAPI backend.
 * The base URL can be configured via REACT_APP_API_BASE; otherwise we fall back to same-origin
 * requests (CRA dev server proxies them to FastAPI via package.json "proxy").
 */
const RAW_BASE = (process.env.REACT_APP_API_BASE || "").replace(/\/+$/, "");
const API_BASE = RAW_BASE;

const apiUrl = (path) => `${API_BASE}${path}`;

export async function fetchImages() {
    const res = await fetch(apiUrl(`/images/`));
    if (!res.ok) throw new Error("Failed to fetch images");
    return res.json();
}

export async function fetchImage(scanId) {
    const res = await fetch(apiUrl(`/images/${scanId}`));
    if (!res.ok) throw new Error("Failed to fetch image");
    return res.json();
}

export async function uploadImage(file, maskFile) {
    const form = new FormData();
    form.append("file", file);
    if (maskFile) {
        form.append("mask_file", maskFile);
    }
    const res = await fetch(apiUrl(`/images/upload`), {
        method: "POST",
        body: form,
    });
    if (!res.ok) throw new Error("Upload failed");
    return res.json();
}

export async function ingestNpz() {
    const res = await fetch(apiUrl(`/images/ingest`), { method: "POST" });
    if (!res.ok) throw new Error("Ingest failed");
    return res.json();
}

export async function deleteScan(scanId) {
    const res = await fetch(apiUrl(`/images/${scanId}`), { method: "DELETE" });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to delete scan");
    }
    return res.json();
}

export async function deleteScans(ids = null) {
    const options = { method: "DELETE" };
    if (ids && ids.length > 0) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify({ ids });
    }
    const res = await fetch(apiUrl(`/images/`), options);
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to delete scans");
    }
    return res.json();
}

export async function fetchMasks(scanId) {
    const res = await fetch(apiUrl(`/masks/${scanId}?_t=${Date.now()}`));
    if (!res.ok) throw new Error("Failed to fetch masks");
    return res.json();
}

export async function saveMask(scanId, pngBlob) {
    const form = new FormData();
    form.append("file", pngBlob, `mask_${scanId}.png`);
    const res = await fetch(apiUrl(`/masks/${scanId}`), {
        method: "POST",
        body: form,
    });
    if (!res.ok) throw new Error("Failed to save mask");
    return res.json();
}

export async function updateMask(maskId, pngBlob) {
    const form = new FormData();
    form.append("file", pngBlob, `mask_${maskId}.png`);
    const res = await fetch(apiUrl(`/masks/${maskId}`), {
        method: "PUT",
        body: form,
    });
    if (!res.ok) throw new Error("Failed to update mask");
    return res.json();
}

export async function deleteMask(maskId) {
    const res = await fetch(apiUrl(`/masks/${maskId}`), {
        method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed to delete mask");
    return res.json();
}

export function scanImageUrl(filename) {
    return apiUrl(`/static/scans/${filename}`);
}

export function maskImageUrl(maskPath, cacheBust = null) {
    const basename = maskPath.split("/").pop();
    let url = apiUrl(`/static/masks/${basename}`);
    if (cacheBust) {
        url += `?t=${encodeURIComponent(cacheBust)}`;
    }
    return url;
}

export async function fetchDeviceInfo() {
    const res = await fetch(apiUrl(`/sam3/device`));
    if (!res.ok) throw new Error("Failed to fetch device info");
    return res.json();
}

export async function compareMasks(scanId, source1, source2) {
    const res = await fetch(apiUrl(`/quality/compare/${scanId}?source1=${source1}&source2=${source2}`));
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Comparison failed. Check if both masks exist.");
    }
    return res.json();
}

export async function generateSam3Mask(scanId, payload = null) {
    const options = {
        method: "POST",
    };
    if (payload && Object.keys(payload).length > 0) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify(payload);
    }
    const res = await fetch(apiUrl(`/sam3/generate/${scanId}`), options);
    if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || "SAM3 generation failed");
    }
    return res.json();
}

export async function updateCustomBox(scanId, box) {
    const res = await fetch(apiUrl(`/images/${scanId}/custom-box`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ box: box ?? null }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to update custom box");
    }
    return res.json();
}

export async function renameMask(maskId, label) {
    const res = await fetch(apiUrl(`/masks/${maskId}/label`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: label ?? null }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to rename mask");
    }
    return res.json();
}
