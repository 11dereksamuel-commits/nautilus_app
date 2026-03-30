"use client";

import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import styles from './MediaPreviewModal.module.css';

interface MediaPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  mediaUrl: string;
  mediaType: string;
}

export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({ 
  isOpen, 
  onClose, 
  mediaUrl, 
  mediaType 
}) => {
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
    <div className={`${styles.overlay} ${isClosing ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={handleClose}>
      <div className={`${styles.content} ${isClosing ? 'animate-scale-out' : 'animate-scale-in'}`} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeBtn} onClick={handleClose}>
          <X size={32} />
        </button>
        {mediaType.startsWith('image/') ? (
          <img src={mediaUrl} alt="Preview" className={styles.image} />
        ) : mediaType.startsWith('audio/') ? (
          <audio controls src={mediaUrl} className={styles.audio} autoPlay />
        ) : (
          <div style={{ color: 'white' }}>Formato no soportado</div>
        )}
      </div>
    </div>
  );
};
