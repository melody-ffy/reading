import { useState, useEffect, useCallback } from 'react';
import type { FontSizeKey, ReaderSettings } from '../types';

const PROGRESS_KEY = 'winter_reading_completed_days_v1';
const SETTINGS_KEY = 'winter_reading_reader_settings_v1';

const DEFAULT_SETTINGS: ReaderSettings = {
  showPinyin: true,
  fontSize: 'md',
};

export function useReadingProgress() {
  const [completedDays, setCompletedDays] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(completedDays));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [completedDays]);

  const markCompleted = useCallback((dayId: string) => {
    setCompletedDays((prev) => (prev.includes(dayId) ? prev : [...prev, dayId]));
  }, []);

  const toggleCompleted = useCallback((dayId: string) => {
    setCompletedDays((prev) =>
      prev.includes(dayId) ? prev.filter((id) => id !== dayId) : [...prev, dayId]
    );
  }, []);

  const isCompleted = useCallback(
    (dayId: string) => completedDays.includes(dayId),
    [completedDays]
  );

  return {
    completedDays,
    completedCount: completedDays.length,
    markCompleted,
    toggleCompleted,
    isCompleted,
  };
}

export function useReaderSettings() {
  const [settings, setSettings] = useState<ReaderSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(raw);
      return {
        showPinyin: typeof parsed.showPinyin === 'boolean' ? parsed.showPinyin : true,
        fontSize: (['sm', 'md', 'lg', 'xl'] as FontSizeKey[]).includes(parsed.fontSize)
          ? parsed.fontSize
          : 'md',
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  const togglePinyin = useCallback(() => {
    setSettings((prev) => ({ ...prev, showPinyin: !prev.showPinyin }));
  }, []);

  const setFontSize = useCallback((fontSize: FontSizeKey) => {
    setSettings((prev) => ({ ...prev, fontSize }));
  }, []);

  return {
    settings,
    togglePinyin,
    setFontSize,
  };
}
