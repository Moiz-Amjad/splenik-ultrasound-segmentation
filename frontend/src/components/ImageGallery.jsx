import React, { useState, useEffect, useCallback } from "react";
import { IconCircleCheck, IconBot, IconPen, IconCloudDownload, IconRefresh } from "./Icons";
import { fetchImages, ingestNpz, deleteScans, scanImageUrl } from "../api/client";
import "./ImageGallery.css";

export default function ImageGallery({ onSelectScan }) {
    const [scans, setScans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [ingesting, setIngesting] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState(null);
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [selectionMode, setSelectionMode] = useState(false);

    const loadScans = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchImages();
            setScans(data);
            setSelectedIds(new Set());
            setSelectionMode(false);
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadScans();
    }, [loadScans]);

    const handleIngest = async () => {
        setIngesting(true);
        try {
            const res = await ingestNpz();
            alert(res.message);
            loadScans();
        } catch (e) {
            alert("Ingest failed: " + e.message);
        } finally {
            setIngesting(false);
        }
    };

    const toggleSelection = (scanId, checked) => {
        if (!selectionMode) {
            return;
        }
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (checked) {
                next.add(scanId);
            } else {
                next.delete(scanId);
            }
            return next;
        });
    };

    const handleDeleteSelected = async () => {
        if (selectedIds.size === 0 || deleting) return;
        if (!window.confirm(`Delete ${selectedIds.size} selected scan(s)? This removes all associated masks.`)) {
            return;
        }
        setDeleting(true);
        try {
            await deleteScans(Array.from(selectedIds));
            await loadScans();
        } catch (e) {
            alert("Delete failed: " + e.message);
        } finally {
            setDeleting(false);
        }
    };

    const handleSelectMenu = (event) => {
        const value = event.target.value;
        if (value === "enable") {
            if (scans.length > 0) {
                setSelectionMode(true);
            }
        } else if (value === "all") {
            if (scans.length > 0) {
                setSelectionMode(true);
                setSelectedIds(new Set(scans.map((s) => s.id)));
            }
        }
        event.target.value = "";
    };

    const handleExitSelection = () => {
        setSelectionMode(false);
        setSelectedIds(new Set());
    };

    const handleCardClick = (scan) => {
        if (selectionMode) {
            const isSelected = selectedIds.has(scan.id);
            toggleSelection(scan.id, !isSelected);
        } else {
            onSelectScan(scan);
        }
    };

    const selectedCount = selectedIds.size;

    return (
        <div className="gallery">
            <div className="gallery-header">
                <h2>Ultrasound Scans</h2>
                <button
                    className="btn btn-secondary"
                    onClick={handleIngest}
                    disabled={ingesting}
                >
                    {ingesting ? (
                        "Importing…"
                    ) : (
                        <>
                            <IconCloudDownload className="btn-icon" />
                            Import Sample Dataset
                        </>
                    )}
                </button>
                <button className="btn btn-ghost icon-btn" onClick={loadScans} aria-label="Refresh scan list">
                    <IconRefresh />
                </button>
            </div>

            <div className="selection-controls">
                <label className="selection-dropdown">
                    <span>Selection</span>
                    <select defaultValue="" onChange={handleSelectMenu} disabled={loading || scans.length === 0}>
                        <option value="" disabled>
                            Select…
                        </option>
                        <option value="enable">Select items</option>
                        <option value="all">Select all</option>
                    </select>
                </label>
                {selectionMode && (
                    <div className="selection-panel">
                        <span className="selection-info">
                            {selectedCount > 0 ? `${selectedCount} selected` : "Click thumbnails to select"}
                        </span>
                        <div className="selection-actions">
                            <button
                                className="btn btn-danger"
                                onClick={handleDeleteSelected}
                                disabled={selectedCount === 0 || deleting}
                            >
                                {deleting ? "Deleting…" : "Delete Selected"}
                            </button>
                            <button className="btn btn-secondary" onClick={handleExitSelection} disabled={deleting}>
                                Done Selecting
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {loading && <div className="gallery-status">Loading scans…</div>}
            {error && <div className="gallery-status error">{error}</div>}
            {!loading && scans.length === 0 && (
                <div className="gallery-status">
                    No scans yet. Upload an image or import the sample dataset.
                </div>
            )}

            <div className="gallery-grid">
                {scans.map((scan) => (
                    <div
                        key={scan.id}
                        className={`gallery-card ${selectionMode && selectedIds.has(scan.id) ? "selected" : ""}`}
                        onClick={() => handleCardClick(scan)}
                    >
                        {selectionMode && (
                            <label
                                className="card-select-toggle"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <input
                                    type="checkbox"
                                    checked={selectedIds.has(scan.id)}
                                    onChange={(e) => toggleSelection(scan.id, e.target.checked)}
                                    aria-label={`Select ${scan.filename}`}
                                />
                                <span className="custom-checkbox" aria-hidden="true" />
                            </label>
                        )}
                        <div className="card-image-wrap">
                            <img
                                src={scanImageUrl(scan.filename)}
                                alt={scan.filename}
                                loading="lazy"
                            />
                        </div>
                        <div className="card-info">
                            <span className="card-name">{scan.filename}</span>
                            <div className="card-badges">
                                {scan.ground_truth_count > 0 && (
                                    <span className="badge badge-gt">
                                        <IconCircleCheck />
                                        {scan.ground_truth_count}
                                    </span>
                                )}
                                {scan.sam3_auto_count > 0 && (
                                    <span className="badge badge-sam3">
                                        <IconBot />
                                        {scan.sam3_auto_count}
                                    </span>
                                )}
                                {scan.human_edit_count > 0 && (
                                    <span className="badge badge-human">
                                        <IconPen />
                                        {scan.human_edit_count}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
