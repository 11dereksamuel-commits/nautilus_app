"use client";

import React, { useState, useEffect } from "react";
import { X, Terminal } from "lucide-react";

export type LogEntry = {
  id: string;
  agent: string;
  action: string;
  timestamp: string;
  status: 'pending' | 'success' | 'error';
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
  logs: LogEntry[];
}

export function TransparencyModal({ isOpen, onClose, logs }: Props) {
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (isOpen) setIsClosing(false);
  }, [isOpen]);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(onClose, 350);
  };

  if (!isOpen) return null;

  return (
    <div className={`wizard-overlay ${isClosing ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={handleClose}>
      <div className={`wizard-card modal-large ${isClosing ? 'animate-scale-out' : 'animate-scale-in'}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Terminal size={20} className="glow-cyan" />
            <h3>Terminal de Transparencia</h3>
          </div>
          <button className="icon-btn" onClick={handleClose}><X size={24} /></button>
        </div>
        
        <div className="logs-container">
          {logs.length === 0 ? (
            <p className="empty-logs">No hay actividad en el estudio seleccionado.</p>
          ) : (
            logs.map(log => (
              <div key={log.id} className={`log-entry ${log.status}`}>
                <span className="log-time">[{log.timestamp}]</span>
                <span className="log-agent">{log.agent}:</span>
                <span className="log-action">{log.action}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
