import React, { useState } from "react";
import { IconLayers } from "./components/Icons";
import ImageGallery from "./components/ImageGallery";
import UploadPanel from "./components/UploadPanel";
import MaskCanvas from "./components/MaskCanvas";
import "./index.css";

function App() {
  const [view, setView] = useState("gallery"); // "gallery" | "editor"
  const [selectedScan, setSelectedScan] = useState(null);

  const handleSelectScan = (scan) => {
    setSelectedScan(scan);
    setView("editor");
  };

  const handleUploaded = (scanData) => {
    setSelectedScan(scanData);
    setView("editor");
  };

  const handleBack = () => {
    setView("gallery");
    setSelectedScan(null);
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="logo">
          <IconLayers className="logo-icon" />
          <h1>SPLENIK</h1>
        </div>
        <span className="header-subtitle" style={{ color: 'rgba(255,255,255,0.5)', marginLeft: '1rem', borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: '1rem' }}>
          Ultrasound Spleen Segmentation
        </span>
      </header>

      <main className="app-main">
        {view === "gallery" && (
          <>
            <UploadPanel onUploaded={handleUploaded} />
            <ImageGallery onSelectScan={handleSelectScan} />
          </>
        )}
        {view === "editor" && selectedScan && (
          <MaskCanvas scan={selectedScan} onBack={handleBack} />
        )}
      </main>
    </div>
  );
}

export default App;
