import React from "react";
import {
    IconArrowLeft,
    IconBrush,
    IconBot,
    IconEye,
    IconEyeOff,
    IconSave,
    IconSquarePen,
    IconTrash,
    IconEraser,
    IconPen,
    IconCircleCheck,
    IconPencil,
    IconX,
} from "./Icons";
import "./ControlPanel.css";
const TOOLS = [
    { id: "brush", label: "Brush", title: "Freehand draw", Icon: IconBrush },
    { id: "eraser", label: "Eraser", title: "Erase mask", Icon: IconEraser },
    { id: "clear", label: "Clear", title: "Clear all drawing", Icon: IconTrash },
];

const LAYERS = [
    { source: "ground_truth", label: "Ground Truth", color: "rgba(76,175,80,0.55)", Icon: IconCircleCheck },
    { source: "sam3_auto", label: "SAM3 Auto", color: "rgba(171,71,188,0.55)", Icon: IconBot },
    { source: "human_edit", label: "Human Edit", color: "rgba(255,152,0,0.55)", Icon: IconPen },
];

export default function ControlPanel({
    activeTool,
    onToolChange,
    brushSize,
    onBrushSizeChange,
    visibleLayers,
    onToggleLayer,
    onSave,
    onBack,
    saving,
    masks = [],
    onEditMask,
    editingMask,
    onCancelEdit,
    onDeleteMask,
    onRenameMask,
    onGenerateSam3,
    generating,
    boxPreference,
    onBoxPreferenceChange,
    onEnterBoxMode,
    boxMode,
    customBox,
    boxVisible,
    onToggleBoxVisibility,
}) {
    const editableMasks = masks.filter(
        (m) => m.source === "human_edit" || m.source === "sam3_auto"
    );

    const getMaskLabel = (mask) => {
        if (mask.label && mask.label.trim()) return mask.label.trim();
        if (mask.source === "sam3_auto") return `SAM3 Mask #${mask.id}`;
        if (mask.source === "human_edit") return `Human Edit #${mask.id}`;
        if (mask.source === "ground_truth") return `Ground Truth #${mask.id}`;
        return `Mask #${mask.id}`;
    };

    return (
        <div className="control-panel">
            <button className="btn btn-ghost back-btn" onClick={onBack}>
                <IconArrowLeft className="btn-icon" />
                <span>Back to Gallery</span>
            </button>

            {/* AI Segmentation */}
            <div className="cp-section">
                <h4>AI Segmentation</h4>
                <button
                    className="btn btn-primary generate-btn"
                    onClick={onGenerateSam3}
                    disabled={generating}
                >
                    {generating ? (
                        <>
                            <span className="spinner-small" /> Running SAM3…
                        </>
                    ) : (
                        <>
                            <IconBot className="btn-icon" />
                            Generate SAM3 Mask
                        </>
                    )}
                </button>
            </div>

            <div className="cp-section">
                <h4>SAM Box</h4>
                <div className="box-toggle-row">
                    <label className={`box-option ${boxPreference === "default" ? "active" : ""}`}>
                        <input
                            type="radio"
                            name="box-mode"
                            value="default"
                            checked={boxPreference === "default"}
                            onChange={() => onBoxPreferenceChange("default")}
                        />
                        Default Box
                    </label>
                    <label className={`box-option ${boxPreference === "custom" ? "active" : ""}`}>
                        <input
                            type="radio"
                            name="box-mode"
                            value="custom"
                            checked={boxPreference === "custom"}
                            onChange={() => onBoxPreferenceChange("custom")}
                        />
                        Custom Box
                    </label>
                </div>
                <button
                    className="btn btn-secondary draw-box-btn"
                    onClick={onEnterBoxMode}
                    type="button"
                >
                    <IconSquarePen className="btn-icon" />
                    {boxMode ? "Drawing…" : "Draw Custom Box"}
                </button>
                {customBox && boxPreference === "custom" && (
                    <button
                        className="btn btn-ghost toggle-box-visibility-btn"
                        onClick={onToggleBoxVisibility}
                        type="button"
                    >
                        {boxVisible ? (
                            <>
                                <IconEyeOff className="btn-icon" />
                                Hide Box Overlay
                            </>
                        ) : (
                            <>
                                <IconEye className="btn-icon" />
                                Show Box Overlay
                            </>
                        )}
                    </button>
                )}
                {boxMode && (
                    <div className="box-mode-indicator">Click and drag on the image…</div>
                )}
            </div>

            <div className="cp-section">
                <h4>Drawing Tools</h4>
                <div className="tool-row">
                    {TOOLS.map((t) => (
                        <button
                            key={t.id}
                            className={`btn tool-btn ${activeTool === t.id ? "active" : ""}`}
                            title={t.title}
                            onClick={() => onToolChange(t.id)}
                        >
                            <t.Icon aria-hidden="true" />
                            <span>{t.label}</span>
                        </button>
                    ))}
                </div>
                {(activeTool === "brush" || activeTool === "eraser") && (
                    <div className="brush-size-row">
                        <label>Size: {brushSize}px</label>
                        <input
                            type="range"
                            min="2"
                            max="40"
                            value={brushSize}
                            onChange={(e) => onBrushSizeChange(Number(e.target.value))}
                        />
                    </div>
                )}
            </div>

            <div className="cp-section">
                <h4>Mask Layers</h4>
                {LAYERS.map((l) => (
                    <label key={l.source} className="layer-toggle">
                        <input
                            type="checkbox"
                            checked={!!visibleLayers[l.source]}
                            onChange={() => onToggleLayer(l.source)}
                        />
                        <span
                            className="layer-swatch"
                            style={{ background: l.color }}
                        />
                        <span className="layer-label">
                            <l.Icon className="layer-icon" aria-hidden="true" />
                            {l.label}
                        </span>
                    </label>
                ))}
            </div>

            {/* Edit / Overwrite existing masks */}
            {editableMasks.length > 0 && (
                <div className="cp-section">
                    <h4>Edit Existing Mask</h4>
                    <p className="edit-hint">
                        Load a mask onto the canvas. Edit it, then save to overwrite or save as new.
                    </p>
                    <div className="edit-mask-list">
                        {editableMasks.map((m) => (
                            <div key={m.id} className="edit-mask-row">
                                <button
                                    className={`btn edit-mask-btn ${editingMask && editingMask.id === m.id ? "editing-active" : "btn-secondary"}`}
                                    onClick={() => onEditMask(m)}
                                    title={`Load ${m.source} mask #${m.id} onto drawing canvas`}
                                    style={{ flex: 1 }}
                                >
                                    <span className="mask-label-text">{getMaskLabel(m)}</span>
                                    {editingMask && editingMask.id === m.id && " (editing)"}
                                </button>
                                <button
                                    className="btn btn-secondary rename-mask-btn"
                                    onClick={() => onRenameMask(m)}
                                    title="Rename this mask"
                                    aria-label={`Rename ${getMaskLabel(m)}`}
                                >
                                    <IconPencil />
                                </button>
                                {(m.source === "human_edit" || m.source === "sam3_auto") && (
                                    <button
                                        className="btn btn-secondary delete-mask-btn"
                                        onClick={() => onDeleteMask(m.id)}
                                        title="Delete this mask"
                                        aria-label={`Delete ${getMaskLabel(m)}`}
                                    >
                                        <IconTrash />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Editing indicator + cancel */}
            {editingMask && (
                <div className="cp-section editing-banner">
                    <span className="editing-label">
                        <IconPen className="banner-icon" />
                        Editing {getMaskLabel(editingMask)}
                    </span>
                    <button className="btn btn-ghost cancel-edit-btn" onClick={onCancelEdit}>
                        <IconX className="btn-icon" />
                        Cancel Edit
                    </button>
                </div>
            )}

            <div className="cp-section">
                <button
                    className="btn btn-primary save-btn"
                    onClick={onSave}
                    disabled={saving}
                >
                    {saving ? (
                        "Saving…"
                    ) : (
                        <>
                            <IconSave className="btn-icon" />
                            {editingMask ? `Overwrite Mask #${editingMask.id}` : "Save as New Mask"}
                        </>
                    )}
                </button>
            </div>


        </div>
    );
}
