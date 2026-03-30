"use client";

import React, { useState, useRef, useEffect } from 'react';
import { Send, Zap, Info, Mic, Paperclip, Settings, X, Trash2 } from 'lucide-react';
import { useQuery, useMutation } from '@apollo/client/react';
import { gql } from '@apollo/client';

import { StudioTabs } from '@/shared/components/ui/StudioTabs';
import { TransparencyModal, LogEntry } from '@/shared/components/ui/TransparencyModal';
import { MediaPreviewModal } from '@/shared/components/ui/modals/MediaPreviewModal';
import { SettingsModal } from '@/shared/components/ui/modals/SettingsModal';
import { Input } from '@/shared/components/ui/atoms/Input';
import { VoiceWave } from '@/shared/components/ui/atoms/VoiceWave';
import { CustomAudioPlayer } from '@/shared/components/ui/atoms/CustomAudioPlayer';
import { compressImage } from '@/shared/utils/imageCompression';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './ChatApp.module.css';

const GET_MESSAGES = gql`
  query GetMessages($studio: String!) {
    messages(studio: $studio) {
      id
      studio
      text
      sender
      mediaUrl
      mediaType
      timestamp
    }
  }
`;

const SEND_MESSAGE = gql`
  mutation SendMessage($studio: String!, $text: String, $sender: String!, $mediaUrl: String, $mediaType: String) {
    sendMessage(studio: $studio, text: $text, sender: $sender, mediaUrl: $mediaUrl, mediaType: $mediaType) {
      id
      text
      sender
      mediaUrl
      mediaType
      timestamp
    }
  }
`;

import { AlertSystem, showAlert } from '@/shared/components/ui/AlertSystem';
import { ProcessMonitor } from '@/shared/components/ui/ProcessMonitor';

export const ChatApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState('Global');
  const [modalOpen, setModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<{ url: string; type: string } | null>(null);
  
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  const [pendingAttachments, setPendingAttachments] = useState<{ url: string; type: string }[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  
  const recognitionRef = useRef<any>(null);
  const [transcript, setTranscript] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'es-ES';
        rec.onresult = (event: any) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              setTranscript(prev => prev + ' ' + event.results[i][0].transcript);
            }
          }
        };
        recognitionRef.current = rec;
      }
    }
  }, []);

  const { data, refetch } = useQuery<{ messages: any[] }>(GET_MESSAGES, { 
    variables: { studio: activeTab },
    fetchPolicy: 'network-only'
  });
  
  const [sendMessage] = useMutation(SEND_MESSAGE);

  const messages = data?.messages || [];

  useEffect(() => {
    refetch();
  }, [activeTab, refetch]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const addLog = (agent: string, action: string, status: LogEntry['status']) => {
    setLogs(prev => [
      ...prev, 
      { id: Date.now().toString(), agent, action, timestamp: new Date().toLocaleTimeString(), status }
    ]);
  };

  const processNautilusCommand = async (text: string, media: { url: string; type: string }[] | null) => {
    setLogs([]);
    addLog('Orchestrator', 'Creando sesión autónoma...', 'pending');
    setIsThinking(true);

    try {
      // 1. Store in DB via GraphQL
      await sendMessage({
        variables: {
          studio: activeTab,
          text: text,
          sender: 'user',
          mediaUrl: media ? JSON.stringify(media) : null,
          mediaType: media ? 'application/json' : null
        },
        refetchQueries: [{ query: GET_MESSAGES, variables: { studio: activeTab } }]
      });

      // 2. Call Orchestrator API
      const resp = await fetch('/api/orchestrator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studio: activeTab,
          text: text,
          media: media
        })
      });
      const data = await resp.json();
      
      if (data.error) throw new Error(data.error);

      if (data.directResponse) {
        setIsThinking(false);
        addLog('Orchestrator', 'Misión re-enrutada para aclaración.', 'success');
        await sendMessage({
          variables: {
            studio: activeTab,
            text: data.directResponse,
            sender: 'bot',
            mediaUrl: null,
            mediaType: null
          },
          refetchQueries: [{ query: GET_MESSAGES, variables: { studio: activeTab } }]
        });
        return;
      }

      const taskId = data.taskId;
      addLog('Orchestrator', `Sesión iniciada: ${taskId}`, 'success');
      addLog(data.meta.routedStudio, 'Procesando en segundo plano...', 'pending');
      
      // POLLING LOOP
      let taskDone = false;
      let attempts = 0;
      
      while (!taskDone && attempts < 120) {
        attempts++;
        await new Promise(r => setTimeout(r, 2000));
        
        const taskStatusResp = await fetch(`/api/tasks/${taskId}`);
        const { task } = await taskStatusResp.json();
        
        if (!task) continue; // Safety check for Next.js 15+ async params or race conditions
        
        if (task.status === 'done') {
          taskDone = true;
          setIsThinking(false);
          addLog(task.studio, 'Respuesta lista.', 'success');
          showAlert("success", "Tarea Completada", `El estudio ${task.studio} ha finalizado con éxito.`);
          
          await sendMessage({
            variables: {
              studio: activeTab,
              text: task.result,
              sender: 'bot',
              mediaUrl: JSON.stringify({ taskId: task.id, studio: task.studio }),
              mediaType: 'meta/json'
            },
            refetchQueries: [{ query: GET_MESSAGES, variables: { studio: activeTab } }]
          });
          
          // Delete ephemeral task
          fetch(`/api/tasks/${taskId}`, { method: 'DELETE' }).catch(console.error);
          
        } else if (task.status === 'error' || task.status === 'stopped') {
          taskDone = true;
          setIsThinking(false);
          addLog('System', `Sesión interrumpida: ${task.status}`, 'error');
          showAlert("error", "Sesión Fallida", task.result || "La tarea fue detenida.");
          
          // Delete ephemeral task
          fetch(`/api/tasks/${taskId}`, { method: 'DELETE' }).catch(console.error);
        }
      }
    } catch (error: any) {
       console.error(error);
       addLog('System', `Error Fatal: ${error.message || 'Error Desconocido'}`, 'error');
       showAlert("error", "Error Crítico", error.message);
       setIsThinking(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() && pendingAttachments.length === 0) return;
    const textToSend = input.trim();
    const mediaToSend = pendingAttachments.length > 0 ? pendingAttachments : null;
    
    setInput('');
    setPendingAttachments([]);
    
    await processNautilusCommand(textToSend, mediaToSend);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      setMediaRecorder(recorder);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        
        // Dynamic logging for clarity
        setLogs([]);
        addLog('Multimedia', 'Comprimiendo audio para análisis...', 'pending');
        
        try {
          const { compressAudio } = await import('@/shared/utils/audioCompression');
          const compressedDataUrl = await compressAudio(audioBlob);
          addLog('Multimedia', 'Audio comprimido con éxito (16kHz WAV).', 'success');

          // Final audio processing and command execution
          await processNautilusCommand(transcript.trim(), [{ url: compressedDataUrl, type: 'audio/wav' }]);
        } catch (e) {
          addLog('Multimedia', 'Error al procesar audio.', 'error');
        }

        stream.getTracks().forEach(track => track.stop());
        audioChunksRef.current = [];
      };

      recorder.start();
      setIsRecording(true);
      setTranscript('');
      recognitionRef.current?.start();
    } catch (err) {
      console.error("Mic error:", err);
      alert("Permiso de micrófono denegado.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
      recognitionRef.current?.stop();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/')) {
      const compressed = await compressImage(file);
      setPendingAttachments(prev => [...prev, { url: compressed, type: file.type }]);
    } else {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onloadend = () => {
        setPendingAttachments(prev => [...prev, { url: reader.result as string, type: file.type }]);
      };
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
    setPendingAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const renderMedia = (msg: any) => {
    if (!msg.mediaUrl) return null;
    let mediaList = [];
    if (msg.mediaType === 'application/json') {
      try {
        mediaList = JSON.parse(msg.mediaUrl);
      } catch(e) { return null; }
    } else {
      mediaList = [{ url: msg.mediaUrl, type: msg.mediaType }];
    }

    return mediaList.map((m: any, idx: number) => {
      if (m.type.startsWith('image/')) {
        return <img key={idx} src={m.url} alt="Media" className={styles.thumbnail} onClick={() => setPreviewMedia({ url: m.url, type: m.type })} />
      } else if (m.type.startsWith('audio/')) {
        return <CustomAudioPlayer key={idx} src={m.url} />
      } else {
        return <a key={idx} href={m.url} download style={{ color: '#00ffff', fontSize: '0.8rem' }}>📎 Ver adjunto</a>
      }
    });
  };

  return (
    <div className={styles.chatLayout}>
      <div className={styles.headerContainer}>
        <div className={styles.headerBar}>
          <div className={styles.headerBrand}>DSPP</div>
          <div style={{ display: 'flex', gap: '1.2rem', alignItems: 'center' }}>
            <div className={styles.onlineBadge} onClick={() => setMonitorOpen(true)} style={{ cursor: 'pointer' }}>
              <Zap size={16} fill="currentColor" />
              <span>Sistema Online</span>
            </div>
            <button className={styles.actionBtn} onClick={() => setSettingsOpen(true)}>
              <Settings size={20} />
            </button>
          </div>
        </div>
        <StudioTabs activeTab={activeTab} onTabSelect={setActiveTab} />
      </div>

      <div className={styles.chatHistory}>
        {messages.map((msg: any) => (
          <div key={msg.id} className={`${styles.messageBubble} ${msg.sender === 'user' ? styles.messageUser : styles.messageBot} animate-slide-up`}>
            {msg.text && (
              <div className={styles.markdownContent}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {msg.text}
                </ReactMarkdown>
              </div>
            )}
            {msg.mediaType === 'meta/json' ? (
               <div style={{ fontSize: '0.75rem', color: '#888', marginTop: '0.5rem' }}>
                 {new Date().toLocaleString('es-ES', { 
                   day: '2-digit', 
                   month: 'long', 
                   year: 'numeric', 
                   hour: '2-digit', 
                   minute: '2-digit',
                   hour12: true 
                 })}
               </div>
            ) : (
               <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                 {renderMedia(msg)}
               </div>
            )}
          </div>
        ))}
        {isThinking && (
          <div style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '1rem' }} className="animate-fade-in">
            <div className={`${styles.messageBubble} ${styles.messageBot}`}>Analizando vía Orchestrator...</div>
            <button className={styles.actionBtn} onClick={() => setModalOpen(true)}><Info size={16} /></button>
          </div>
        )}
        <div ref={endOfMessagesRef} />
      </div>

      {isRecording && (
        <div className={styles.recordingOverlay}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '8px', height: '8px', background: '#ff3b30', borderRadius: '50%' }} />
            <VoiceWave />
          </div>
          <button className={styles.actionBtn} onClick={stopRecording} style={{ color: '#00ffff' }}>
            <Send size={18} />
          </button>
        </div>
      )}

      <div className={styles.chatInputArea}>
        {pendingAttachments.length > 0 && (
          <div className={styles.attachmentGallery}>
            {pendingAttachments.map((att, idx) => (
              <div key={idx} className={styles.attachmentPreview}>
                {att.type.startsWith('image/') ? (
                  <img src={att.url} alt="To send" className={styles.previewImage} />
                ) : (
                  <div style={{ color: '#00ffff', fontSize: '0.8rem' }}>Archivo</div>
                )}
                <button className={styles.removeAttachment} onClick={() => removeAttachment(idx)}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={styles.inputWrapper}>
          <button className={styles.actionBtn} onClick={() => fileInputRef.current?.click()}><Paperclip size={20} /></button>
          <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileChange} />
          <Input 
            placeholder={`Chatear con ${activeTab}...`} 
            value={input} 
            onChange={(e) => setInput(e.target.value)} 
            onKeyDown={(e) => e.key === 'Enter' && handleSend()} 
          />
          {(!input.trim() && pendingAttachments.length === 0) ? (
            <button 
              className={`${styles.actionBtn} ${isRecording ? styles.recordingActive : ''}`} 
              onMouseDown={startRecording} 
              onMouseUp={stopRecording}
              onTouchStart={startRecording}
              onTouchEnd={stopRecording}
            >
              <Mic size={20} />
            </button>
          ) : (
            <button className={styles.sendBtn} onClick={handleSend}>
              <Send size={20} />
            </button>
          )}
        </div>
      </div>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <TransparencyModal isOpen={modalOpen} onClose={() => setModalOpen(false)} logs={logs} />
      {previewMedia && (
        <MediaPreviewModal 
          isOpen={!!previewMedia} 
          onClose={() => setPreviewMedia(null)} 
          mediaUrl={previewMedia.url} 
          mediaType={previewMedia.type} 
        />
      )}

      {/* NEW AUTONOMOUS COMPONENTS */}
      <AlertSystem />
      <ProcessMonitor isOpen={monitorOpen} onClose={() => setMonitorOpen(false)} />
    </div>
  );
};
