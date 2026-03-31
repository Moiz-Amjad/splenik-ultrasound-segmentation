import React, {
    useRef,
    useEffect,
    useState,
    useCallback,
    useMemo,
} from "react";
import { IconRefresh } from "./Icons";
import {
    fetchImage,
    fetchMasks,
    scanImageUrl,
    maskImageUrl,
    saveMask,
    updateMask,
    deleteMask,
    fetchDeviceInfo,
    generateSam3Mask,
    compareMasks,
    updateCustomBox,
    renameMask,
} from "../api/client";
import ControlPanel from "./ControlPanel";
import DataQualityPanel from "./DataQualityPanel";
import "./MaskCanvas.css";

// Source colors (solid, used for pixel-level compositing)
const SOURCE_COLORS = {
    ground_truth: { r: 76, g: 175, b: 80 },   // green
    sam3_auto: { r: 171, g: 71, b: 188 },   // purple
    human_edit: { r: 255, g: 152, b: 0 },    // orange
};

// Overlap blend colors
const OVERLAP_COLORS = {
    "ground_truth+sam3_auto": { r: 100, g: 120, b: 200 }, // blue-ish
    "ground_truth+human_edit": { r: 200, g: 200, b: 50 },  // yellow
    "sam3_auto+human_edit": { r: 220, g: 100, b: 100 }, // red-ish
    "ground_truth+sam3_auto+human_edit": { r: 255, g: 255, b: 255 }, // white
};

const OVERLAY_ALPHA = 0.55;

const LEGEND_META = {
    ground_truth: { label: "Ground Truth", color: `rgba(76,175,80,${OVERLAY_ALPHA})` },
    sam3_auto: { label: "SAM3 Auto", color: `rgba(171,71,188,${OVERLAY_ALPHA})` },
    human_edit: { label: "Human Edit", color: `rgba(255,152,0,${OVERLAY_ALPHA})` },
    "ground_truth+sam3_auto": { label: "GT + SAM3", color: `rgba(100,120,200,${OVERLAY_ALPHA})` },
    "ground_truth+human_edit": { label: "GT + Human", color: `rgba(200,200,50,${OVERLAY_ALPHA})` },
    "sam3_auto+human_edit": { label: "SAM3 + Human", color: `rgba(220,100,100,${OVERLAY_ALPHA})` },
    "ground_truth+sam3_auto+human_edit": { label: "All Three", color: `rgba(255,255,255,${OVERLAY_ALPHA})` },
};


export default function MaskCanvas({ scan, onBack }) {
    const containerRef = useRef(null); // measures available space
    const bgCanvasRef = useRef(null);
    const maskCanvasRef = useRef(null);
    const drawCanvasRef = useRef(null);
    const boxOverlayRef = useRef(null);

    const [scanData, setScanData] = useState(null);
    const [masks, setMasks] = useState([]);
    const [activeTool, setActiveTool] = useState("brush");
    const [brushSize, setBrushSize] = useState(10);
    const [saving, setSaving] = useState(false);
    const [visibleLayers, setVisibleLayers] = useState({
        ground_truth: true,
        sam3_auto: true,
        human_edit: true,
    });
    const [imageReady, setImageReady] = useState(false);
    const [displaySize, setDisplaySize] = useState({ w: 300, h: 300 });
    const [cursorPos, setCursorPos] = useState({ x: -100, y: -100, visible: false });
    const [editingMask, setEditingMask] = useState(null); // mask object being edited, or null for new
    const [generating, setGenerating] = useState(false);
    const [deviceInfo, setDeviceInfo] = useState(null);
    const [diceScore, setDiceScore] = useState(null);
    const [comparingMetrics, setComparingMetrics] = useState(false);
    const [customBox, setCustomBox] = useState(null);
    const [boxPreference, setBoxPreference] = useState("default");
    const [boxMode, setBoxMode] = useState(false);
    const [boxDraft, setBoxDraft] = useState(null);
    const [boxVisible, setBoxVisible] = useState(true);

    const isDrawing = useRef(false);
    const isDrawingBox = useRef(false);
    const boxStart = useRef(null);
    const lastScanIdRef = useRef(null);
    const lastBoxPrefRef = useRef("default");
    const canvasSize = useRef({ w: 0, h: 0 }); // actual pixel resolution
    const maskBitmaps = useRef({});

    // ------ Load scan + masks (once) ------
    const loadData = useCallback(async () => {
        try {
            const [sData, mData] = await Promise.all([
                fetchImage(scan.id),
                fetchMasks(scan.id),
            ]);
            setScanData(sData);
            setMasks(mData);
        } catch (e) {
            console.error("Failed to load scan data:", e);
        }
    }, [scan.id]);

    useEffect(() => { loadData(); }, [loadData]);

    useEffect(() => {
        if (!scanData) return;
        setCustomBox(scanData.custom_box || null);
        if (scanData.id !== lastScanIdRef.current) {
            setBoxPreference(scanData.custom_box ? "custom" : "default");
            lastScanIdRef.current = scanData.id;
        } else if (!scanData.custom_box) {
            setBoxPreference("default");
        }
    }, [scanData]);

    useEffect(() => {
        if (boxPreference === "default") {
            if (boxVisible) setBoxVisible(false);
        } else if (
            boxPreference === "custom" &&
            lastBoxPrefRef.current !== "custom" &&
            customBox
        ) {
            setBoxVisible(true);
        }
        lastBoxPrefRef.current = boxPreference;
    }, [boxPreference, boxVisible, customBox]);

    // ------ Load Device Info ------
    useEffect(() => {
        const getDevice = async () => {
            try {
                const info = await fetchDeviceInfo();
                setDeviceInfo(info);
            } catch (e) {
                console.warn("Could not fetch device info", e);
            }
        };
        getDevice();
    }, []);

    // ------ Calculate display size: fill entire container while keeping aspect ratio ------
    const updateDisplaySize = useCallback(() => {
        const { w, h } = canvasSize.current;
        if (w === 0 || h === 0 || !containerRef.current) return;

        const container = containerRef.current;
        const maxW = container.clientWidth;
        const maxH = container.clientHeight;
        const imgRatio = w / h;
        const containerRatio = maxW / maxH;

        let dispW, dispH;
        if (imgRatio > containerRatio) {
            dispW = maxW;
            dispH = maxW / imgRatio;
        } else {
            dispH = maxH;
            dispW = maxH * imgRatio;
        }

        setDisplaySize({ w: Math.floor(dispW), h: Math.floor(dispH) });
    }, []);

    const scanFilename = scanData?.filename;

    // ------ Draw background image ------
    useEffect(() => {
        if (!scanFilename) return;
        const bgCanvas = bgCanvasRef.current;
        const ctx = bgCanvas.getContext("2d");
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            const w = img.width;
            const h = img.height;
            canvasSize.current = { w, h };

            // Set actual pixel resolution on all canvases
            [bgCanvasRef, maskCanvasRef, drawCanvasRef].forEach((ref) => {
                ref.current.width = w;
                ref.current.height = h;
            });

            ctx.drawImage(img, 0, 0);
            setImageReady(true);
            updateDisplaySize();
        };
        img.src = scanImageUrl(scanFilename);
    }, [scanFilename, updateDisplaySize]);

    // Recalc display size on window resize
    useEffect(() => {
        const handleResize = () => updateDisplaySize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, [updateDisplaySize]);

    // ------ Load mask pixel data, then composite ------
    useEffect(() => {
        if (!imageReady) return;
        const { w, h } = canvasSize.current;
        if (w === 0 || h === 0) return;

        const loadPromises = masks.map((mask) => {
            return new Promise((resolve) => {
                const img = new window.Image();
                img.crossOrigin = "anonymous";
                img.onload = () => {
                    const tmp = document.createElement("canvas");
                    tmp.width = w;
                    tmp.height = h;
                    const tmpCtx = tmp.getContext("2d");
                    tmpCtx.drawImage(img, 0, 0, w, h);
                    const imgData = tmpCtx.getImageData(0, 0, w, h);
                    const boolArr = new Uint8Array(w * h);
                    for (let i = 0; i < boolArr.length; i++) {
                        boolArr[i] = imgData.data[i * 4] > 127 ? 1 : 0;
                    }
                    resolve({ source: mask.source, pixels: boolArr });
                };
                img.onerror = () => resolve(null);
                img.src = maskImageUrl(mask.mask_path, mask.created_at);
            });
        });

        Promise.all(loadPromises).then((results) => {
            const merged = {};
            results.forEach((r) => {
                if (!r) return;
                if (!merged[r.source]) {
                    merged[r.source] = new Uint8Array(r.pixels);
                } else {
                    for (let i = 0; i < r.pixels.length; i++) {
                        merged[r.source][i] = merged[r.source][i] | r.pixels[i];
                    }
                }
            });
            maskBitmaps.current = merged;
            compositeOverlay();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [imageReady, masks]);

    // ------ Composite all visible masks with overlap colors ------
    const compositeOverlay = useCallback(() => {
        const canvas = maskCanvasRef.current;
        if (!canvas) return;
        const { w, h } = canvasSize.current;
        if (w === 0 || h === 0) return;

        const ctx = canvas.getContext("2d");
        const overlay = ctx.createImageData(w, h);
        const bitmaps = maskBitmaps.current;
        const sources = ["ground_truth", "sam3_auto", "human_edit"];
        const ALPHA = 140;

        for (let i = 0; i < w * h; i++) {
            const active = [];
            for (const src of sources) {
                if (visibleLayers[src] && bitmaps[src] && bitmaps[src][i]) {
                    active.push(src);
                }
            }
            if (active.length === 0) continue;

            let color;
            if (active.length === 1) {
                color = SOURCE_COLORS[active[0]];
            } else {
                const key = active.sort().join("+");
                color = OVERLAP_COLORS[key] || { r: 255, g: 255, b: 255 };
            }

            const idx = i * 4;
            overlay.data[idx] = color.r;
            overlay.data[idx + 1] = color.g;
            overlay.data[idx + 2] = color.b;
            overlay.data[idx + 3] = ALPHA;
        }

        ctx.putImageData(overlay, 0, 0);
    }, [visibleLayers]);

    useEffect(() => { compositeOverlay(); }, [compositeOverlay]);

    // ------ Drawing logic (uses display size for coordinate mapping) ------
    const getPos = (e) => {
        const canvas = drawCanvasRef.current;
        const rect = canvas.getBoundingClientRect();
        // Map from displayed CSS size → actual pixel coordinates
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY,
        };
    };

    const startDraw = (e) => {
        if (boxMode || activeTool === "clear") return;
        isDrawing.current = true;
        const ctx = drawCanvasRef.current.getContext("2d");
        const pos = getPos(e);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
    };

    const draw = (e) => {
        if (boxMode) {
            return;
        }
        // Update cursor preview position
        const rect = drawCanvasRef.current.getBoundingClientRect();
        setCursorPos({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            visible: true,
        });

        if (!isDrawing.current) return;
        const ctx = drawCanvasRef.current.getContext("2d");
        const pos = getPos(e);

        ctx.lineWidth = brushSize;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        if (activeTool === "brush") {
            ctx.globalCompositeOperation = "source-over";
            ctx.strokeStyle = "rgba(255, 152, 0, 0.7)";
        } else if (activeTool === "eraser") {
            ctx.globalCompositeOperation = "destination-out";
            ctx.strokeStyle = "rgba(0,0,0,1)";
        }

        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
    };

    const endDraw = () => { isDrawing.current = false; };

    const handleMouseEnter = (e) => {
        const rect = drawCanvasRef.current.getBoundingClientRect();
        setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true });
    };

    const handleMouseLeave = () => {
        endDraw();
        setCursorPos((p) => ({ ...p, visible: false }));
    };

    const handleToolChange = (tool) => {
        if (tool === "clear") {
            const ctx = drawCanvasRef.current.getContext("2d");
            ctx.clearRect(0, 0, canvasSize.current.w, canvasSize.current.h);
        }
        setActiveTool(tool);
    };

    const handleToggleLayer = (source) => {
        setVisibleLayers((prev) => ({ ...prev, [source]: !prev[source] }));
    };

    const handleBoxPreferenceChange = (pref) => {
        setBoxPreference(pref);
    };

    const handleEnterBoxMode = () => {
        if (!imageReady) return;
        if (boxMode) {
            handleBoxModeCancel();
            return;
        }
        setBoxMode(true);
        setBoxDraft(null);
        boxStart.current = null;
        isDrawingBox.current = false;
    };

    const handleBoxModeCancel = () => {
        setBoxMode(false);
        setBoxDraft(null);
        boxStart.current = null;
        isDrawingBox.current = false;
        compositeOverlay();
    };

    const handleToggleBoxVisibility = () => {
        setBoxVisible((prev) => !prev);
    };

    const getBoxPos = (e) => {
        const overlay = boxOverlayRef.current;
        if (!overlay) return null;
        const rect = overlay.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return null;
        const scaleX = canvasSize.current.w / rect.width;
        const scaleY = canvasSize.current.h / rect.height;
        const clamp = (val, max) => Math.min(Math.max(0, val), max);
        return {
            x: clamp((e.clientX - rect.left) * scaleX, canvasSize.current.w),
            y: clamp((e.clientY - rect.top) * scaleY, canvasSize.current.h),
        };
    };

    const handleBoxMouseDown = (e) => {
        if (!boxMode) return;
        e.preventDefault();
        const pos = getBoxPos(e);
        if (!pos) return;
        isDrawingBox.current = true;
        boxStart.current = pos;
        setBoxDraft([pos.x, pos.y, pos.x, pos.y]);
    };

    const handleBoxMouseMove = (e) => {
        if (!boxMode || !isDrawingBox.current) return;
        e.preventDefault();
        const pos = getBoxPos(e);
        if (!pos || !boxStart.current) return;
        const start = boxStart.current;
        setBoxDraft([
            Math.min(start.x, pos.x),
            Math.min(start.y, pos.y),
            Math.max(start.x, pos.x),
            Math.max(start.y, pos.y),
        ]);
    };

    const handleBoxMouseUp = async () => {
        if (!boxMode || !isDrawingBox.current) return;
        isDrawingBox.current = false;
        if (!boxDraft) {
            handleBoxModeCancel();
            return;
        }
        const [x1, y1, x2, y2] = boxDraft;
        if (x2 - x1 < 5 || y2 - y1 < 5) {
            alert("Box too small. Drag a larger area.");
            handleBoxModeCancel();
            return;
        }
        const normalized = [Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2)];
        try {
            const res = await updateCustomBox(scan.id, normalized);
            setCustomBox(res.custom_box);
            setScanData((prev) => (prev ? { ...prev, custom_box: res.custom_box } : prev));
            setBoxPreference("custom");
            setBoxVisible(true);
        } catch (e) {
            alert(e.message);
        } finally {
            handleBoxModeCancel();
        }
    };

    const handleRefreshMasks = async () => {
        try {
            const mData = await fetchMasks(scan.id);
            setMasks(mData);
            setEditingMask((prev) => {
                if (!prev) return prev;
                return mData.find((m) => m.id === prev.id) || null;
            });
        } catch (e) {
            console.error("Failed to refresh masks:", e);
        }
    };

    // ------ Edit existing mask: load it onto the drawing canvas ------
    const handleEditMask = (mask) => {
        const { w, h } = canvasSize.current;
        if (w === 0 || h === 0) return;

        setEditingMask(mask); // track which mask we're editing

        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            const drawCtx = drawCanvasRef.current.getContext("2d");
            drawCtx.clearRect(0, 0, w, h);

            const tmp = document.createElement("canvas");
            tmp.width = w;
            tmp.height = h;
            const tmpCtx = tmp.getContext("2d");
            tmpCtx.drawImage(img, 0, 0, w, h);
            const maskData = tmpCtx.getImageData(0, 0, w, h);

            const drawData = drawCtx.createImageData(w, h);
            for (let i = 0; i < maskData.data.length; i += 4) {
                if (maskData.data[i] > 127) {
                    drawData.data[i] = 255;
                    drawData.data[i + 1] = 152;
                    drawData.data[i + 2] = 0;
                    drawData.data[i + 3] = 178;
                }
            }
            drawCtx.putImageData(drawData, 0, 0);
        };
        img.src = maskImageUrl(mask.mask_path, mask.created_at);
    };

    const handleCancelEdit = () => {
        setEditingMask(null);
        const ctx = drawCanvasRef.current.getContext("2d");
        ctx.clearRect(0, 0, canvasSize.current.w, canvasSize.current.h);
    };

    // ------ Save ------
    const handleSave = async () => {
        setSaving(true);
        try {
            const { w, h } = canvasSize.current;
            const ctx = drawCanvasRef.current.getContext("2d");
            const imgData = ctx.getImageData(0, 0, w, h);
            const mask = ctx.createImageData(w, h);

            for (let i = 0; i < imgData.data.length; i += 4) {
                const alpha = imgData.data[i + 3];
                const val = alpha > 30 ? 255 : 0;
                mask.data[i] = val;
                mask.data[i + 1] = val;
                mask.data[i + 2] = val;
                mask.data[i + 3] = 255;
            }

            const tmpCanvas = document.createElement("canvas");
            tmpCanvas.width = w;
            tmpCanvas.height = h;
            tmpCanvas.getContext("2d").putImageData(mask, 0, 0);

            const blob = await new Promise((resolve) =>
                tmpCanvas.toBlob(resolve, "image/png")
            );

            if (editingMask) {
                // Overwrite existing mask
                await updateMask(editingMask.id, blob);
                alert(`Mask #${editingMask.id} updated!`);
                setEditingMask(null);
            } else {
                // Save as new
                await saveMask(scan.id, blob);
                alert("New mask saved!");
            }
            handleRefreshMasks();
            ctx.clearRect(0, 0, w, h);
        } catch (e) {
            alert("Failed to save mask: " + e.message);
        } finally {
            setSaving(false);
        }
    };

    // ------ Delete ------
    const handleDeleteMask = async (maskId) => {
        const target = masks.find((m) => m.id === maskId);
        const fallbackLabel = target
            ? (target.label && target.label.trim())
                ? target.label.trim()
                : `${target.source === "sam3_auto" ? "SAM3" : "Human"} Mask #${target.id}`
            : `Mask #${maskId}`;
        if (!window.confirm(`Delete ${fallbackLabel}? This cannot be undone.`)) return;
        try {
            await deleteMask(maskId);
            if (editingMask && editingMask.id === maskId) {
                handleCancelEdit();
            }
            alert("Mask deleted successfully!");
            handleRefreshMasks();
        } catch (e) {
            alert("Failed to delete mask: " + e.message);
        }
    };

    const handleRenameMask = async (mask) => {
        const baseLabel = mask.label && mask.label.trim()
            ? mask.label.trim()
            : mask.source === "sam3_auto"
                ? `SAM3 Mask #${mask.id}`
                : mask.source === "human_edit"
                    ? `Human Edit #${mask.id}`
                    : `Mask #${mask.id}`;
        const next = window.prompt("Enter a mask name", baseLabel);
        if (next === null) return;
        const trimmed = next.trim();
        try {
            await renameMask(mask.id, trimmed || null);
            await handleRefreshMasks();
        } catch (e) {
            alert(e.message);
        }
    };

    // ------ Generate SAM3 Mask ------
    const handleGenerateSam3 = async () => {
        setGenerating(true);
        try {
            let payload = null;
            if (boxPreference === "custom") {
                if (!customBox) {
                    alert("Draw a custom box first.");
                    return;
                }
                payload = { use_custom_box: true };
            }
            await generateSam3Mask(scan.id, payload);
            handleRefreshMasks();
        } catch (e) {
            alert(e.message);
        } finally {
            setGenerating(false);
        }
    };

    // ------ Compare Masks (Data Quality) ------
    const handleCompareMasks = async (source1, source2) => {
        setComparingMetrics(true);
        setDiceScore(null);
        try {
            const data = await compareMasks(scan.id, source1, source2);
            setDiceScore(data.dice_score);
        } catch (e) {
            alert(e.message);
        } finally {
            setComparingMetrics(false);
        }
    };

    // Inline style for explicit pixel sizing (prevents aspect ratio distortion)
    const canvasStyle = {
        width: displaySize.w + "px",
        height: displaySize.h + "px",
    };

    // Brush cursor display size (account for canvas scale)
    const brushDisplaySize = (() => {
        const { w } = canvasSize.current;
        if (w === 0 || displaySize.w === 0) return brushSize;
        return brushSize * (displaySize.w / w);
    })();

    const getDisplayRect = (box) => {
        const { w, h } = canvasSize.current;
        if (!box || !Array.isArray(box) || w === 0 || h === 0) return null;
        const scaleX = displaySize.w / w;
        const scaleY = displaySize.h / h;
        return {
            left: (box[0] / w) * displaySize.w,
            top: (box[1] / h) * displaySize.h,
            width: (box[2] - box[0]) * scaleX,
            height: (box[3] - box[1]) * scaleY,
        };
    };

    const customBoxRect = getDisplayRect(customBox);
    const draftBoxRect = getDisplayRect(boxDraft);

    const legendItems = useMemo(() => {
        const hasGroundTruth = masks.some((m) => m.source === "ground_truth");
        const hasSam3 = masks.some((m) => m.source === "sam3_auto");
        const hasHuman = masks.some((m) => m.source === "human_edit");
        const items = [];

        if (hasGroundTruth) {
            items.push({ key: "ground_truth", ...LEGEND_META.ground_truth });
        }
        if (hasSam3) {
            items.push({ key: "sam3_auto", ...LEGEND_META.sam3_auto });
        }
        if (hasHuman) {
            items.push({ key: "human_edit", ...LEGEND_META.human_edit });
        }
        if (hasGroundTruth && hasSam3) {
            items.push({ key: "ground_truth+sam3_auto", ...LEGEND_META["ground_truth+sam3_auto"] });
        }
        if (hasGroundTruth && hasHuman) {
            items.push({ key: "ground_truth+human_edit", ...LEGEND_META["ground_truth+human_edit"] });
        }
        if (hasSam3 && hasHuman) {
            items.push({ key: "sam3_auto+human_edit", ...LEGEND_META["sam3_auto+human_edit"] });
        }
        if (hasGroundTruth && hasSam3 && hasHuman) {
            items.push({ key: "ground_truth+sam3_auto+human_edit", ...LEGEND_META["ground_truth+sam3_auto+human_edit"] });
        }
        return items;
    }, [masks]);

    return (
        <div className="mask-editor">
            <ControlPanel
                activeTool={activeTool}
                onToolChange={handleToolChange}
                brushSize={brushSize}
                onBrushSizeChange={setBrushSize}
                visibleLayers={visibleLayers}
                onToggleLayer={handleToggleLayer}
                onSave={handleSave}
                onBack={onBack}
                saving={saving}
                masks={masks}
                onEditMask={handleEditMask}
                editingMask={editingMask}
                onCancelEdit={handleCancelEdit}
                onDeleteMask={handleDeleteMask}
                onRenameMask={handleRenameMask}
                onGenerateSam3={handleGenerateSam3}
                generating={generating}
                boxPreference={boxPreference}
                onBoxPreferenceChange={handleBoxPreferenceChange}
                onEnterBoxMode={handleEnterBoxMode}
                boxMode={boxMode}
                customBox={customBox}
                boxVisible={boxVisible}
                onToggleBoxVisibility={handleToggleBoxVisibility}
            />
            <div className="canvas-area">
                <div className="canvas-toolbar">
                    <h3 className="canvas-title">
                        {scanData ? scanData.filename : "Loading…"}
                        <span className="mask-count">
                            {masks.length} mask{masks.length !== 1 ? "s" : ""}
                        </span>
                    </h3>
                    <button className="btn btn-ghost icon-btn" onClick={handleRefreshMasks} title="Refresh masks">
                        <IconRefresh />
                    </button>
                </div>
                <div className="canvas-container" ref={containerRef}>
                    <div className="canvas-stack" style={canvasStyle}>
                        <canvas ref={bgCanvasRef} className="canvas-layer" style={canvasStyle} />
                        <canvas ref={maskCanvasRef} className="canvas-layer" style={canvasStyle} />
                        <canvas
                            ref={drawCanvasRef}
                            className="canvas-layer draw-layer"
                            style={{ ...canvasStyle, pointerEvents: boxMode ? "none" : "auto" }}
                            onMouseDown={startDraw}
                            onMouseMove={draw}
                            onMouseUp={endDraw}
                            onMouseEnter={handleMouseEnter}
                            onMouseLeave={handleMouseLeave}
                        />
                        <div
                            ref={boxOverlayRef}
                            className={`canvas-layer box-overlay ${boxMode ? "active" : ""}`}
                            style={{ ...canvasStyle, pointerEvents: boxMode ? "auto" : "none" }}
                            onMouseDown={handleBoxMouseDown}
                            onMouseMove={handleBoxMouseMove}
                            onMouseUp={handleBoxMouseUp}
                            onMouseLeave={handleBoxMouseUp}
                        >
                            {boxMode && (
                                <div className="box-mode-hint">
                                    Click and drag to set the SAM box
                                </div>
                            )}
                            {draftBoxRect && (
                                <div
                                    className="box-rect draft"
                                    style={{
                                        left: draftBoxRect.left,
                                        top: draftBoxRect.top,
                                        width: draftBoxRect.width,
                                        height: draftBoxRect.height,
                                    }}
                                />
                            )}
                            {!boxMode && customBoxRect && boxVisible && (
                                <div
                                    className="box-rect persistent"
                                    style={{
                                        left: customBoxRect.left,
                                        top: customBoxRect.top,
                                        width: customBoxRect.width,
                                        height: customBoxRect.height,
                                    }}
                                />
                            )}
                        </div>
                        {/* Brush cursor preview */}
                        {cursorPos.visible && !boxMode && (activeTool === "brush" || activeTool === "eraser") && (
                            <div
                                className="brush-cursor"
                                style={{
                                    left: cursorPos.x - brushDisplaySize / 2,
                                    top: cursorPos.y - brushDisplaySize / 2,
                                    width: brushDisplaySize,
                                    height: brushDisplaySize,
                                    borderColor: activeTool === "brush"
                                        ? "rgba(255,152,0,0.8)"
                                        : "rgba(255,255,255,0.8)",
                                }}
                            />
                        )}
                        {legendItems.length > 0 && (
                            <div className="mask-legend">
                                {legendItems.map((item) => (
                                    <div key={item.key} className="legend-item">
                                        <span
                                            className="legend-swatch"
                                            style={{ background: item.color }}
                                        />
                                        <span className="legend-label">{item.label}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            <DataQualityPanel 
                onCompareMasks={handleCompareMasks}
                diceScore={diceScore}
                comparingMetrics={comparingMetrics}
                deviceInfo={deviceInfo}
            />
        </div>
    );
}
