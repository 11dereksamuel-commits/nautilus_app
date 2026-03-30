"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { X, CheckCircle, AlertCircle, Info, Bell } from "lucide-react";
import styles from "./AlertSystem.module.css";

export type AlertType = "success" | "error" | "warning" | "info";

export interface AlertData {
  id: string;
  type: AlertType;
  title: string;
  message: string;
}

// Global alert trigger
export const showAlert = (type: AlertType, title: string, message: string) => {
  if (typeof window === "undefined") return;
  const event = new CustomEvent("nautilus-alert", { 
    detail: { id: Date.now().toString(), type, title, message } 
  });
  window.dispatchEvent(event);
};

export const AlertSystem: React.FC = () => {
  const [alerts, setAlerts] = useState<AlertData[]>([]);
  const timersRef = useRef<{ [key: string]: { remaining: number; startedAt: number; timerId: any } }>({});

  const removeAlert = useCallback((id: string) => {
    setAlerts(prev => prev.filter(a => a.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id].timerId);
      delete timersRef.current[id];
    }
  }, []);

  const startTimer = useCallback((id: string, duration: number) => {
    const timerId = setTimeout(() => removeAlert(id), duration);
    timersRef.current[id] = {
      remaining: duration,
      startedAt: Date.now(),
      timerId
    };
  }, [removeAlert]);

  const handleMouseEnter = (id: string) => {
    if (timersRef.current[id]) {
      const { timerId, startedAt, remaining } = timersRef.current[id];
      clearTimeout(timerId);
      const passed = Date.now() - startedAt;
      timersRef.current[id].remaining = Math.max(0, remaining - passed);
    }
  };

  const handleMouseLeave = (id: string) => {
    if (timersRef.current[id]) {
      const remaining = timersRef.current[id].remaining;
      if (remaining > 50) { // arbitrary small buffer
        const timerId = setTimeout(() => removeAlert(id), remaining);
        timersRef.current[id].timerId = timerId;
        timersRef.current[id].startedAt = Date.now();
      } else {
        removeAlert(id);
      }
    }
  };

  useEffect(() => {
    const handleNewAlert = (e: any) => {
      const newAlert = e.detail as AlertData;
      setAlerts(prev => [...prev, newAlert]);
      startTimer(newAlert.id, 5000); // 5 seconds
    };

    window.addEventListener("nautilus-alert", handleNewAlert);
    return () => window.removeEventListener("nautilus-alert", handleNewAlert);
  }, [startTimer]);

  return (
    <div className={styles.alertContainer}>
      {alerts.map(alert => (
        <div 
          key={alert.id} 
          className={`${styles.alertCard} ${styles[alert.type]} animate-scale-in`}
          onMouseEnter={() => handleMouseEnter(alert.id)}
          onMouseLeave={() => handleMouseLeave(alert.id)}
        >
          <div className={styles.iconArea}>
            {alert.type === "success" && <CheckCircle className={styles.glowCyan} size={24} />}
            {alert.type === "error" && <AlertCircle className={styles.glowMagenta} size={24} />}
            {alert.type === "warning" && <Bell className={styles.glowYellow} size={24} />}
            {alert.type === "info" && <Info className={styles.glowCyan} size={24} />}
          </div>
          
          <div className={styles.contentArea}>
            <h4 className={styles.title}>{alert.title}</h4>
            <p className={styles.message}>{alert.message}</p>
          </div>

          <button className={styles.closeBtn} onClick={() => removeAlert(alert.id)}>
            <X size={18} />
          </button>
          
          <div className={styles.progressBar}>
             <div className={styles.progressFill}></div>
          </div>
        </div>
      ))}
    </div>
  );
};
