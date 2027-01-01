import { useState, useEffect, useCallback, useRef } from 'react';
import type { FontSizeKey, ReaderSettings } from '../types';

const PROGRESS_KEY = 'winter_reading_completed_days_v1';
const CHECKIN_DATES_KEY = 'reading_checkin_dates_v1';
const SETTINGS_KEY = 'winter_reading_reader_settings_v1';
const COOKIE_KEY = 'wr_progress_v1';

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

function uniqueSorted(arr: string[]): string[] {
  return Array.from(new Set(arr.filter((x) => typeof x === 'string' && x.length > 0))).sort();
}

function readCookieBackup(): { completedDays: string[]; checkInDates: string[] } {
  try {
    const match = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${COOKIE_KEY}=`));
    if (!match) return { completedDays: [], checkInDates: [] };
    const raw = decodeURIComponent(match.slice(COOKIE_KEY.length + 1));
    const parsed = JSON.parse(raw) as { d?: unknown; c?: unknown };
    return {
      completedDays: Array.isArray(parsed.d)
        ? parsed.d.filter((x): x is string => typeof x === 'string')
        : [],
      checkInDates: Array.isArray(parsed.c)
        ? parsed.c.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return { completedDays: [], checkInDates: [] };
  }
}

function writeLocalBackup(completedDays: string[], checkInDates: string[]) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(completedDays));
    localStorage.setItem(CHECKIN_DATES_KEY, JSON.stringify(checkInDates));
  } catch {
    // Ignore storage quota / private mode errors
  }
  try {
    const payload = JSON.stringify({ d: completedDays, c: checkInDates });
    // Keep within cookie size safety limit (~3.5 KB)
    if (payload.length < 3400) {
      document.cookie = `${COOKIE_KEY}=${encodeURIComponent(payload)}; path=/; max-age=31536000; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie restrictions
  }
}

function readInitialLocal(): { completedDays: string[]; checkInDates: string[] } {
  let lsDays: string[] = [];
  let lsDates: string[] = [];
  try {
    const rawDays = localStorage.getItem(PROGRESS_KEY);
    if (rawDays) {
      const parsed = JSON.parse(rawDays);
      if (Array.isArray(parsed)) {
        lsDays = parsed.filter((x): x is string => typeof x === 'string');
      }
    }
    const rawDates = localStorage.getItem(CHECKIN_DATES_KEY);
    if (rawDates) {
      const parsed = JSON.parse(rawDates);
      if (Array.isArray(parsed)) {
        lsDates = parsed.filter((x): x is string => typeof x === 'string');
      }
    }
  } catch {
    // Ignore
  }
  const ck = readCookieBackup();
  return {
    completedDays: uniqueSorted([...lsDays, ...ck.completedDays]),
    checkInDates: uniqueSorted([...lsDates, ...ck.checkInDates]),
  };
}

async function pushToCloud(completedDays: string[], checkInDates: string[]) {
  try {
    const res = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completedDays, checkInDates }),
      keepalive: true,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      completedDays?: string[];
      checkInDates?: string[];
    };
    return {
      completedDays: Array.isArray(data.completedDays) ? data.completedDays : completedDays,
      checkInDates: Array.isArray(data.checkInDates) ? data.checkInDates : checkInDates,
    };
  } catch {
    return null;
  }
}

export function useReadingProgress() {
  const initialRef = useRef<{ completedDays: string[]; checkInDates: string[] } | null>(null);
  if (initialRef.current === null) {
    initialRef.current = readInitialLocal();
  }
  const [completedDays, setCompletedDays] = useState<string[]>(initialRef.current.completedDays);
  const [checkInDates, setCheckInDates] = useState<string[]>(initialRef.current.checkInDates);

  const stateRef = useRef({ completedDays, checkInDates });
  stateRef.current = { completedDays, checkInDates };

  // Sync with cloud (/api/progress backed by Vercel Blob) on mount & when returning to tab
  const syncFromCloud = useCallback(async () => {
    try {
      const res = await fetch('/api/progress', { cache: 'no-store' });
      if (!res.ok) return;
      const cloud = (await res.json()) as {
        completedDays?: string[];
        checkInDates?: string[];
      };
      const cloudDays = Array.isArray(cloud.completedDays) ? cloud.completedDays : [];
      const cloudDates = Array.isArray(cloud.checkInDates) ? cloud.checkInDates : [];

      const cur = stateRef.current;
      const mergedDays = uniqueSorted([...cur.completedDays, ...cloudDays]);
      const mergedDates = uniqueSorted([...cur.checkInDates, ...cloudDates]);

      writeLocalBackup(mergedDays, mergedDates);
      setCompletedDays(mergedDays);
      setCheckInDates(mergedDates);

      // If this device had local records not yet in cloud, upload them seamlessly
      const cloudDaySet = new Set(cloudDays);
      const cloudDateSet = new Set(cloudDates);
      const hasLocalExtras =
        mergedDays.some((d) => !cloudDaySet.has(d)) ||
        mergedDates.some((d) => !cloudDateSet.has(d));

      if (hasLocalExtras) {
        await pushToCloud(mergedDays, mergedDates);
      }
    } catch {
      // Offline or local dev without Blob: localStorage + cookie still keep everything intact
    }
  }, []);

  useEffect(() => {
    void syncFromCloud();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [syncFromCloud]);

  const markCompleted = useCallback((dayId: string) => {
    const todayKey = getLocalDateKey();
    const cur = stateRef.current;
    const nextDays = uniqueSorted([...cur.completedDays, dayId]);
    const nextDates = uniqueSorted([...cur.checkInDates, todayKey]);

    // Write synchronously right away so even an instant refresh never drops it!
    stateRef.current = { completedDays: nextDays, checkInDates: nextDates };
    writeLocalBackup(nextDays, nextDates);
    setCompletedDays(nextDays);
    setCheckInDates(nextDates);

    // Sync to cloud (union-merged on server) with keepalive
    void pushToCloud(nextDays, nextDates).then((merged) => {
      if (!merged) return;
      const finalDays = uniqueSorted([...stateRef.current.completedDays, ...merged.completedDays]);
      const finalDates = uniqueSorted([...stateRef.current.checkInDates, ...merged.checkInDates]);
      writeLocalBackup(finalDays, finalDates);
      setCompletedDays(finalDays);
      setCheckInDates(finalDates);
    });
  }, []);

  const toggleCompleted = useCallback((dayId: string) => {
    const cur = stateRef.current;
    const nextDays = cur.completedDays.includes(dayId)
      ? cur.completedDays.filter((id) => id !== dayId)
      : uniqueSorted([...cur.completedDays, dayId]);
    stateRef.current = { ...cur, completedDays: nextDays };
    writeLocalBackup(nextDays, cur.checkInDates);
    setCompletedDays(nextDays);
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
