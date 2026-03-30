"use client";

import React, { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { gql } from '@apollo/client';
import { Card } from '../ui/atoms/Card';
import { Input } from '../ui/atoms/Input';
import { Button } from '../ui/atoms/Button';
import styles from './Wizard.module.css';

const SETUP_NAUTILUS = gql`
  mutation SetupNautilus($name: String!, $tone: String!) {
    setupNautilus(orchestratorName: $name, tone: $tone)
  }
`;

interface WizardProps {
  onComplete: () => void;
}

export const Wizard: React.FC<WizardProps> = ({ onComplete }) => {
  const [name, setName] = useState('');
  const [tone, setTone] = useState('Profesional y Técnico');
  const [setup] = useMutation(SETUP_NAUTILUS);

  const handleStart = async () => {
    if (!name.trim()) return;
    try {
      await setup({ variables: { name, tone } });
      onComplete();
    } catch (error) {
      console.error("Error initializing Nautilus:", error);
    }
  };

  return (
    <div className={styles.wizardOverlay}>
      <Card className={styles.wizardCard}>
        <h1 className={styles.title}>Bienvenido de nuevo</h1>
        <p className={styles.subtitle}>Configura el ADN de tu orquestador NAUTILUS</p>
        
        <div className={styles.inputGroup}>
          <Input 
            placeholder="Nombre del Orquestador..." 
            value={name} 
            onChange={(e) => setName(e.target.value)}
          />
          {/* Se podría agregar un select para el tono aquí más adelante */}
        </div>
        
        <Button onClick={handleStart} variant="primary" fullWidth>
          INICIALIZAR
        </Button>
      </Card>
    </div>
  );
};
