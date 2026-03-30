"use client";

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@apollo/client/react';
import { gql } from '@apollo/client';
import styles from './SettingsModal.module.css';

const GET_SETTINGS = gql`
  query GetSettings {
    settings {
      key
      value
    }
  }
`;

const UPDATE_SETTING = gql`
  mutation UpdateSetting($key: String!, $value: String!) {
    updateSetting(key: $key, value: $value)
  }
`;

const SYNC_TO_DRIVE = gql`
  mutation SyncToDrive {
    syncToDrive
  }
`;

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [cleanupDays, setCleanupDays] = useState('7');
  const [complexThreshold, setComplexThreshold] = useState('2000');
  const [freeAiCount, setFreeAiCount] = useState('3');
  const [isTrainingMode, setIsTrainingMode] = useState(false);
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpHeaders, setMcpHeaders] = useState('{}');
  const [studyModeTime, setStudyModeTime] = useState('10:00');
  const [studyTopic, setStudyTopic] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  
  const { data } = useQuery<{ settings: { key: string, value: string }[] }>(GET_SETTINGS, { skip: !isOpen });
  const [updateSetting] = useMutation(UPDATE_SETTING);
  const [syncToDrive, { loading: syncing }] = useMutation(SYNC_TO_DRIVE);

  useEffect(() => {
    if (isOpen) setIsClosing(false);
  }, [isOpen]);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(onClose, 350);
  };

  useEffect(() => {
    if (data?.settings) {
      const dbSettings = Object.fromEntries(data.settings.map(s => [s.key, s.value]));
      if (dbSettings['CLEANUP_INTERVAL_DAYS']) setCleanupDays(dbSettings['CLEANUP_INTERVAL_DAYS']);
      if (dbSettings['COMPLEX_TOKEN_THRESHOLD']) setComplexThreshold(dbSettings['COMPLEX_TOKEN_THRESHOLD']);
      if (dbSettings['FREE_AI_COUNT']) setFreeAiCount(dbSettings['FREE_AI_COUNT']);
      if (dbSettings['TRAINING_MODE']) setIsTrainingMode(dbSettings['TRAINING_MODE'] === 'true');
      if (dbSettings['MCP_SERVER_URL'] !== undefined) setMcpUrl(dbSettings['MCP_SERVER_URL']);
      if (dbSettings['MCP_HEADERS_JSON']) setMcpHeaders(dbSettings['MCP_HEADERS_JSON']);
      if (dbSettings['STUDY_MODE_TIME']) setStudyModeTime(dbSettings['STUDY_MODE_TIME']);
      if (dbSettings['STUDY_MODE_TOPIC']) setStudyTopic(dbSettings['STUDY_MODE_TOPIC']);
    }
  }, [data]);

  const handleSave = async () => {
    const { showAlert } = await import('@/shared/components/ui/AlertSystem');
    await updateSetting({ variables: { key: 'CLEANUP_INTERVAL_DAYS', value: cleanupDays } });
    await updateSetting({ variables: { key: 'COMPLEX_TOKEN_THRESHOLD', value: complexThreshold } });
    await updateSetting({ variables: { key: 'FREE_AI_COUNT', value: freeAiCount } });
    await updateSetting({ variables: { key: 'TRAINING_MODE', value: isTrainingMode.toString() } });
    await updateSetting({ variables: { key: 'MCP_SERVER_URL', value: mcpUrl } });
    await updateSetting({ variables: { key: 'MCP_HEADERS_JSON', value: mcpHeaders } });
    await updateSetting({ variables: { key: 'STUDY_MODE_TIME', value: studyModeTime } });
    await updateSetting({ variables: { key: 'STUDY_MODE_TOPIC', value: studyTopic } });
    
    showAlert("success", "Ajustes Guardados", "La configuración del núcleo ha sido actualizada, Amo.");
    handleClose();
  };

  const handleSync = async () => {
    const { showAlert } = await import('@/shared/components/ui/AlertSystem');
    await syncToDrive();
    showAlert("success", "Sincronización Completa", "Los datos locales han sido respaldados en su Google Drive.");
  };

  if (!isOpen) return null;

  return (
    <div className={`${styles.overlay} ${isClosing ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={handleClose}>
      <div className={`${styles.modal} ${isClosing ? 'animate-scale-out' : 'animate-scale-in'}`} onClick={(e) => e.stopPropagation()}>
        <h2 className={styles.title}>Configuración del Sistema</h2>
        
        <div className={styles.section}>
          <label className={styles.label}>Ciclo de Limpieza (Días)</label>
          <input 
            type="number" 
            className={styles.input} 
            value={cleanupDays} 
            onChange={(e) => setCleanupDays(e.target.value)}
          />
        </div>

        <div className={styles.section}>
          <label className={styles.label}>Umbral de Tokens para Complejidad</label>
          <input 
            type="number" 
            className={styles.input} 
            value={complexThreshold} 
            onChange={(e) => setComplexThreshold(e.target.value)}
          />
        </div>

        <div className={styles.section}>
          <label className={styles.label}>Nº de IAs Gratuitas (Max 10)</label>
          <input 
            type="number" 
            min="0"
            max="10"
            className={styles.input} 
            value={freeAiCount} 
            onChange={(e) => setFreeAiCount(e.target.value)}
          />
        </div>

        <div className={styles.section} style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(0, 255, 255, 0.05)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(0, 255, 255, 0.1)' }}>
          <input 
            type="checkbox" 
            id="trainingMode"
            className={styles.checkbox}
            checked={isTrainingMode}
            onChange={(e) => setIsTrainingMode(e.target.checked)}
          />
          <label htmlFor="trainingMode" className={styles.label} style={{ marginBottom: 0, color: 'cyan', cursor: 'pointer' }}>
            MODO ENTRENAMIENTO ACTIVO (4PM - 6PM)
          </label>
        </div>

        <div className={styles.section} style={{ marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
          <h3 className={styles.title} style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Conexión Externa (MCP)</h3>
          <label className={styles.label}>URL del Servidor</label>
          <input type="text" className={styles.input} placeholder="https://..." value={mcpUrl} onChange={e => setMcpUrl(e.target.value)} />
          <label className={styles.label} style={{ marginTop: '0.8rem' }}>Headers (JSON)</label>
          <input type="text" className={styles.input} placeholder='{"Authorization": "Bearer..."}' value={mcpHeaders} onChange={e => setMcpHeaders(e.target.value)} />
        </div>

        <div className={styles.section} style={{ marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem' }}>
          <h3 className={styles.title} style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Aprendizaje Autónomo</h3>
          <label className={styles.label}>Hora de Ejecución (HH:MM)</label>
          <input type="time" className={styles.input} value={studyModeTime} onChange={e => setStudyModeTime(e.target.value)} />
          <label className={styles.label} style={{ marginTop: '0.8rem' }}>Tema Central de Estudio</label>
          <input type="text" className={styles.input} placeholder="Física Cuántica..." value={studyTopic} onChange={e => setStudyTopic(e.target.value)} />
        </div>

        <div className={styles.section} style={{ marginTop: '1rem' }}>
          <button 
            className={styles.cancelBtn} 
            onClick={handleSync} 
            disabled={syncing}
            style={{ width: '100%', marginBottom: '1rem', color: '#00ffff', borderColor: 'rgba(0, 255, 255, 0.2)' }}
          >
            {syncing ? 'Sincronizando...' : 'Sincronizar ahora con Google Drive'}
          </button>
        </div>

        <div className={styles.footer}>
          <button className={styles.cancelBtn} onClick={handleClose}>Cancelar</button>
          <button className={styles.saveBtn} onClick={handleSave}>Guardar Cambios</button>
        </div>
      </div>
    </div>
  );
};
