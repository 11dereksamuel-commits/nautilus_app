"use client";

import React, { useRef } from 'react';
import { 
  Search, Code, Languages, FileText, Settings, 
  BookOpen, Activity, Palette, Database,
  ChevronLeft, ChevronRight 
} from 'lucide-react';
import styles from './StudioTabs.module.css';

const STUDIOS = [
  { id: "Global", label: "Global", icon: Database },
  { id: "Research", label: "Research", icon: Search },
  { id: "Content", label: "Content", icon: Languages },
  { id: "Data", label: "Data", icon: FileText },
  { id: "Ops", label: "Ops", icon: Settings },
  { id: "Knowledge", label: "Knowledge", icon: BookOpen },
  { id: "Dev", label: "Dev", icon: Code },
  { id: "Body", label: "Body", icon: Activity },
  { id: "Design", label: "Design", icon: Palette },
];

interface StudioTabsProps {
  activeTab: string;
  onTabSelect: (id: string) => void;
}

export const StudioTabs: React.FC<StudioTabsProps> = ({ activeTab, onTabSelect }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -200 : 200;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <div className={styles.tabsWrapper}>
      <button className={styles.scrollBtn} onClick={() => scroll('left')}>
        <ChevronLeft size={20} />
      </button>

      <div className={styles.scrollContainer} ref={scrollRef}>
        <div className={styles.studioTabsContainer}>
          {STUDIOS.map((studio) => {
            const Icon = studio.icon;
            const isActive = activeTab === studio.id;
            return (
              <button
                key={studio.id}
                className={`${styles.studioTab} ${isActive ? styles.active : ''}`}
                onClick={() => onTabSelect(studio.id)}
              >
                <Icon size={16} />
                <span>{studio.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button className={styles.scrollBtn} onClick={() => scroll('right')}>
        <ChevronRight size={20} />
      </button>
    </div>
  );
};
