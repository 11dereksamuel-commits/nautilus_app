"use client";

import React from 'react';
import { useQuery } from '@apollo/client/react';
import { gql } from '@apollo/client';
import { Wizard } from '../wizard/Wizard';
import { ChatApp } from '../chat/ChatApp';

const GET_STATUS = gql`
  query GetStatus {
    needsOnboarding
    studios { name lead }
  }
`;

export const MainContainer: React.FC = () => {
  const { data, loading, refetch } = useQuery<{ needsOnboarding: boolean }>(GET_STATUS);

  if (loading) {
    return (
      <div style={{ 
        height: '100vh', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        color: '#00ffff',
        fontSize: '1.2rem',
        fontWeight: 'bold',
        letterSpacing: '2px'
      }}>
        CARGANDO SISTEMA NAUTILUS...
      </div>
    );
  }

  if (data?.needsOnboarding) {
    return <Wizard onComplete={() => refetch()} />;
  }

  return <ChatApp />;
};
