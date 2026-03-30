"use client";

import React, { useState, useEffect } from "react";
import { Activity, X, Play, Square, Trash2, Zap } from "lucide-react";
import styles from "./ProcessMonitor.module.css";
import { showAlert } from "./AlertSystem";

export interface ProcessTask {
  id: string;
  studio: string;
  task: string;
  status: "running" | "done" | "error" | "stopped";
  progress: number;
}

interface ProcessMonitorProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProcessMonitor: React.FC<ProcessMonitorProps> = ({ isOpen, onClose }) => {
  const [tasks, setTasks] = useState<ProcessTask[]>([]);
  const [isAnyRunning, setIsAnyRunning] = useState(false);

  // Poll for tasks if modal is open or for the FAB spinner
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const res = await fetch("/api/tasks");
        const data = await res.json();
        setTasks(data.tasks || []);
        setIsAnyRunning((data.tasks || []).some((t: any) => t.status === "running"));
      } catch (e) {
        console.error("Task poll error:", e);
      }
    };

    fetchTasks();
    const interval = setInterval(fetchTasks, 3000);
    return () => clearInterval(interval);
  }, [isOpen]);

  const stopTask = async (id: string) => {
    try {
      await fetch(`/api/tasks/${id}/stop`, { method: "POST" });
      showAlert("info", "Tarea Detenida", `La tarea ${id} ha sido cancelada.`);
    } catch (e) {
      showAlert("error", "Error", "No se pudo detener la tarea.");
    }
  };

  const stopAll = async () => {
    try {
      await fetch("/api/tasks/stop-all", { method: "POST" });
      showAlert("warning", "Sistema Detenido", "Todas las tareas activas han sido canceladas.");
    } catch (e) {
      showAlert("error", "Error", "No se pudo detener el sistema.");
    }
  };

  return (
    <>
      {/* Modal Overlay */}
      {isOpen && (
        <div className={styles.overlay} onClick={onClose}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.header}>
              <div className={styles.titleArea}>
                <Zap size={20} className={styles.glowCyan} />
                <h3>Sintonizador de Procesos</h3>
              </div>
              <div className={styles.actions}>
                <button className={styles.stopAllBtn} onClick={stopAll}>
                  <Square size={16} fill="currentColor" />
                  Parar Todo
                </button>
                <button className={styles.closeBtn} onClick={onClose}>
                  <X size={24} />
                </button>
              </div>
            </div>

            <div className={styles.taskList}>
              {tasks.length === 0 ? (
                <div className={styles.emptyState}>
                  <Activity size={48} className={styles.dimIcon} />
                  <p>No hay procesos activos en el núcleo.</p>
                </div>
              ) : (
                tasks.map(task => (
                  <div key={task.id} className={`${styles.taskItem} ${styles[task.status]}`}>
                    <div className={styles.taskInfo}>
                      <span className={styles.studioLabel}>{task.studio}</span>
                      <p className={styles.taskDesc}>{task.task}</p>
                      <div className={styles.progressContainer}>
                        <div className={styles.progressBar} style={{ width: `${task.progress}%` }}></div>
                      </div>
                    </div>
                    <div className={styles.itemActions}>
                      {task.status === "running" ? (
                        <button className={styles.actionBtn} onClick={() => stopTask(task.id)}>
                          <Square size={16} fill="currentColor" />
                        </button>
                      ) : (
                        <span className={styles.statusText}>{task.status.toUpperCase()}</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
