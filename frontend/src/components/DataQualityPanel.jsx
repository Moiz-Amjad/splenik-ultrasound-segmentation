import React from "react";
import { IconCpu, IconMonitor, IconZap } from "./Icons";
import "./DataQualityPanel.css";

const DEVICE_ICONS = { mps: IconZap, cuda: IconCpu, cpu: IconMonitor };

export default function DataQualityPanel({ onCompareMasks, comparingMetrics, diceScore, deviceInfo }) {
    return (
        <div className="data-quality-panel">
            <div className="dq-section">
                <h4>Data Quality Monitoring</h4>
                <p className="dq-hint">Compare two masks for Dice Coefficient.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                        <label className="dq-label">Source 1:</label>
                        <select id="dq-source1" className="quality-select" defaultValue="ground_truth">
                            <option value="ground_truth">Ground Truth</option>
                            <option value="sam3_auto">SAM3 Auto</option>
                            <option value="human_edit">Human Edit</option>
                        </select>
                    </div>
                    <div style={{textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)'}}>vs</div>
                    <div>
                        <label className="dq-label">Source 2:</label>
                        <select id="dq-source2" className="quality-select" defaultValue="sam3_auto">
                            <option value="ground_truth">Ground Truth</option>
                            <option value="sam3_auto">SAM3 Auto</option>
                            <option value="human_edit">Human Edit</option>
                        </select>
                    </div>
                </div>
                <button 
                    className="btn btn-secondary dq-calc-btn" 
                    onClick={() => {
                        const s1 = document.getElementById('dq-source1').value;
                        const s2 = document.getElementById('dq-source2').value;
                        onCompareMasks(s1, s2);
                    }}
                    disabled={comparingMetrics}
                >
                    {comparingMetrics ? "Calculating..." : "Calculate Score"}
                </button>
                {diceScore !== null && (
                    <div className="dice-score-display">
                        Dice Score: <br/>
                        <span className="dice-score-val">{diceScore.toFixed ? diceScore.toFixed(3) : diceScore}</span>
                    </div>
                )}
            </div>
            {deviceInfo && (
                <div className="dq-device-info">
                    <div className="dq-device-label">Acceleration</div>
                    <div className="dq-device-badge">
                        {(() => {
                            const Icon = DEVICE_ICONS[deviceInfo.device] || IconMonitor;
                            return <Icon className="dq-device-icon" />;
                        })()}
                        <span>{deviceInfo.label}</span>
                    </div>
                </div>
            )}
        </div>
    );
}
