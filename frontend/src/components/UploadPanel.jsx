import React, { useState, useRef } from "react";
import { uploadImage } from "../api/client";
import "./UploadPanel.css";

export default function UploadPanel({ onUploaded }) {
    const [uploading, setUploading] = useState(false);
    const [status, setStatus] = useState("");
    const [scanFile, setScanFile] = useState(null);
    const [maskFile, setMaskFile] = useState(null);

    const scanInputRef = useRef(null);
    const maskInputRef = useRef(null);

    const handleSubmit = async () => {
        if (!scanFile) {
            setStatus("Please select an ultrasound scan first.");
            return;
        }
        if (!scanFile.type.startsWith("image/")) {
            setStatus("Scan must be an image (PNG/JPEG).");
            return;
        }
        if (maskFile && !maskFile.type.startsWith("image/")) {
            setStatus("Mask must be an image (PNG/JPEG).");
            return;
        }

        setUploading(true);
        setStatus("Uploading scan and saving to dataset...");
        try {
            const data = await uploadImage(scanFile, maskFile);
            setStatus(data.message || "Upload complete!");
            if (onUploaded) onUploaded(data.scan);
            // Reset state on success
            setScanFile(null);
            setMaskFile(null);
            setTimeout(() => setStatus(""), 3000);
        } catch (e) {
            setStatus("Upload failed: " + e.message);
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className={`upload-panel ${uploading ? "busy" : ""}`}>
            <h3 className="upload-title">Ingest New Scan</h3>
            
            <div className="upload-form">
                <div 
                    className={`file-input-box ${scanFile ? "selected" : ""}`}
                    onClick={() => !uploading && scanInputRef.current?.click()}
                >
                    <input
                        ref={scanInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={(e) => {
                            if (e.target.files[0]) setScanFile(e.target.files[0]);
                        }}
                        hidden
                    />
                    <span className="file-icon">🩻</span>
                    <span className="file-label">
                        {scanFile ? scanFile.name : "Select Ultrasound Scan*"}
                    </span>
                </div>

                <div 
                    className={`file-input-box ${maskFile ? "selected" : ""}`}
                    onClick={() => !uploading && maskInputRef.current?.click()}
                >
                    <input
                        ref={maskInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={(e) => {
                            if (e.target.files[0]) setMaskFile(e.target.files[0]);
                        }}
                        hidden
                    />
                    <span className="file-icon">🟢</span>
                    <span className="file-label">
                        {maskFile ? maskFile.name : "Select Ground Truth Mask (Optional)"}
                    </span>
                </div>

                <button 
                    className="upload-submit-btn" 
                    onClick={handleSubmit}
                    disabled={uploading || !scanFile}
                >
                    {uploading ? "Uploading..." : "Upload to Gallery"}
                </button>
            </div>

            {uploading && <div className="spinner"></div>}
            {status && <p className={`upload-status ${uploading ? 'uploading' : ''}`}>{status}</p>}
        </div>
    );
}
