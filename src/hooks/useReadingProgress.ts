import { useState, useEffect, useCallback } from 'react';
import type { FontSizeKey, ReaderSettings } from '../types';

const PROGRESS_KEY = 'winter_reading_completed_days_v1';
const CHECKIN_DATES_KEY = 'reading_checkin_dates_v1';
const SETTINGS_KEY = 'winter_reading_reader_settings_v1';

const DEFAULT_SETTINGS: ReaderSettings = {
  showPinyin: true,
  fontSize: 'lg',
};

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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

  const [checkInDates, setCheckInDates] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CHECKIN_DATES_KEY);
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

  useEffect(() => {
    try {
      localStorage.setItem(CHECKIN_DATES_KEY, JSON.stringify(checkInDates));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [checkInDates]);

  const markCompleted = useCallback((dayId: string) => {
    setCompletedDays((prev) => (prev.includes(dayId) ? prev : [...prev, dayId]));
    const todayKey = getLocalDateKey();
    setCheckInDates((prev) => (prev.includes(todayKey) ? prev : [...prev, todayKey]));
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
    checkInDates,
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
        fontSize: parsed.fontSize === 'xl' ? 'xl' : 'lg',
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
