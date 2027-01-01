import { useCallback, useEffect, useState } from 'react';

export type DoctorThemeId = 'blue' | 'emerald' | 'lemon' | 'burgundy';

export type DoctorThemeConfig = {
  id: DoctorThemeId;
  label: string;
  swatch: string;
  accent: string;
  accentHover: string;
  accentForeground: string;
  accentSoft: string;
  accentText: string;
  accentTextDark: string;
  accentSecondary: string;
  accentSecondaryText: string;
  accentSecondaryTextDark: string;
  accentTertiary: string;
  hoverLight: string;
  hoverDark: string;
  heroGradient: string;
  heroForeground: string;
  heroShadow: string;
  softHeroGradient: string;
  softHeroBorder: string;
  softHeroShadow: string;
  glowTopRight: string;
  glowBottomRight: string;
  glowMid: string;
  glowBottomLeft: string;
};

export const DOCTOR_THEMES: Record<DoctorThemeId, DoctorThemeConfig> = {
  blue: {
    id: 'blue',
    label: 'Ocean Blue',
    swatch: '#2563EB',
    accent: '#2563EB',
    accentHover: '#1D4ED8',
    accentForeground: '#FFFFFF',
    accentSoft: 'rgba(37, 99, 235, 0.12)',
    accentText: '#2563EB',
    accentTextDark: '#38BDF8',
    accentSecondary: '#0EA5E9',
    accentSecondaryText: '#0284C7',
    accentSecondaryTextDark: '#7DD3FC',
    accentTertiary: '#60A5FA',
    hoverLight: '#E8F0FE',
    hoverDark: 'rgba(56, 189, 248, 0.14)',
    heroGradient: 'linear-gradient(135deg, #2563EB 0%, #2563EB 50%, #0EA5E9 100%)',
    heroForeground: '#FFFFFF',
    heroShadow: '0 14px 34px rgba(37, 99, 235, 0.25)',
    softHeroGradient:
      'linear-gradient(135deg, rgba(59, 130, 246, 0.75) 0%, rgba(59, 130, 246, 0.72) 50%, rgba(56, 189, 248, 0.70) 100%)',
    softHeroBorder: 'rgba(125, 211, 252, 0.45)',
    softHeroShadow: '0 12px 30px rgba(59, 130, 246, 0.16)',
    glowTopRight: 'rgba(125, 211, 252, 0.35)',
    glowBottomRight: 'rgba(59, 130, 246, 0.25)',
    glowMid: 'rgba(147, 197, 253, 0.25)',
    glowBottomLeft: 'rgba(59, 130, 246, 0.20)',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Green',
    swatch: '#059669',
    accent: '#059669',
    accentHover: '#047857',
    accentForeground: '#FFFFFF',
    accentSoft: 'rgba(5, 150, 105, 0.12)',
    accentText: '#059669',
    accentTextDark: '#34D399',
    accentSecondary: '#34D399',
    accentSecondaryText: '#0D9488',
    accentSecondaryTextDark: '#5EEAD4',
    accentTertiary: '#14B8A6',
    hoverLight: '#E6F7F0',
    hoverDark: 'rgba(52, 211, 153, 0.15)',
    heroGradient: 'linear-gradient(135deg, #059669 0%, #059669 50%, #10B981 100%)',
    heroForeground: '#FFFFFF',
    heroShadow: '0 14px 34px rgba(5, 150, 105, 0.25)',
    softHeroGradient:
      'linear-gradient(135deg, rgba(5, 150, 105, 0.78) 0%, rgba(16, 185, 129, 0.74) 55%, rgba(52, 211, 153, 0.70) 100%)',
    softHeroBorder: 'rgba(110, 231, 183, 0.45)',
    softHeroShadow: '0 12px 30px rgba(16, 185, 129, 0.18)',
    glowTopRight: 'rgba(110, 231, 183, 0.34)',
    glowBottomRight: 'rgba(16, 185, 129, 0.24)',
    glowMid: 'rgba(52, 211, 153, 0.20)',
    glowBottomLeft: 'rgba(16, 185, 129, 0.20)',
  },
  lemon: {
    id: 'lemon',
    label: 'Lemon Yellow',
    swatch: '#EAB308',
    accent: '#EAB308',
    accentHover: '#CA8A04',
    accentForeground: '#0F172A',
    accentSoft: 'rgba(234, 179, 8, 0.16)',
    accentText: '#A16207',
    accentTextDark: '#FACC15',
    accentSecondary: '#F59E0B',
    accentSecondaryText: '#B45309',
    accentSecondaryTextDark: '#FDE047',
    accentTertiary: '#FCD34D',
    hoverLight: '#FEF7DC',
    hoverDark: 'rgba(250, 204, 21, 0.16)',
    heroGradient: 'linear-gradient(135deg, #EAB308 0%, #FACC15 55%, #FDE047 100%)',
    heroForeground: '#0F172A',
    heroShadow: '0 14px 34px rgba(234, 179, 8, 0.26)',
    softHeroGradient:
      'linear-gradient(135deg, rgba(234, 179, 8, 0.80) 0%, rgba(250, 204, 21, 0.76) 55%, rgba(253, 224, 71, 0.74) 100%)',
    softHeroBorder: 'rgba(253, 224, 71, 0.55)',
    softHeroShadow: '0 12px 30px rgba(234, 179, 8, 0.18)',
    glowTopRight: 'rgba(253, 224, 71, 0.38)',
    glowBottomRight: 'rgba(234, 179, 8, 0.24)',
    glowMid: 'rgba(254, 240, 138, 0.28)',
    glowBottomLeft: 'rgba(234, 179, 8, 0.20)',
  },
  burgundy: {
    id: 'burgundy',
    label: 'Burgundy',
    swatch: '#881337',
    accent: '#881337',
    accentHover: '#6D0F2C',
    accentForeground: '#FFFFFF',
    accentSoft: 'rgba(136, 19, 55, 0.12)',
    accentText: '#881337',
    accentTextDark: '#FB7185',
    accentSecondary: '#E11D48',
    accentSecondaryText: '#BE123C',
    accentSecondaryTextDark: '#FDA4AF',
    accentTertiary: '#FB7185',
    hoverLight: '#FBECEF',
    hoverDark: 'rgba(251, 113, 133, 0.16)',
    heroGradient: 'linear-gradient(135deg, #881337 0%, #9F1239 50%, #BE123C 100%)',
    heroForeground: '#FFFFFF',
    heroShadow: '0 14px 34px rgba(136, 19, 55, 0.26)',
    softHeroGradient:
      'linear-gradient(135deg, rgba(136, 19, 55, 0.82) 0%, rgba(159, 18, 57, 0.78) 55%, rgba(190, 18, 60, 0.74) 100%)',
    softHeroBorder: 'rgba(251, 113, 133, 0.40)',
    softHeroShadow: '0 12px 30px rgba(136, 19, 55, 0.18)',
    glowTopRight: 'rgba(251, 113, 133, 0.28)',
    glowBottomRight: 'rgba(159, 18, 57, 0.24)',
    glowMid: 'rgba(244, 63, 94, 0.18)',
    glowBottomLeft: 'rgba(159, 18, 57, 0.20)',
  },
};

export const DOCTOR_THEME_LIST: DoctorThemeConfig[] = [
  DOCTOR_THEMES.blue,
  DOCTOR_THEMES.emerald,
  DOCTOR_THEMES.lemon,
  DOCTOR_THEMES.burgundy,
];

const STORAGE_KEY = 'hellodoc:doctor-theme';
const CHANGE_EVENT = 'hellodoc:doctor-theme-change';

function readStoredTheme(): DoctorThemeId {
  if (typeof window === 'undefined') return 'blue';
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw && raw in DOCTOR_THEMES) return raw as DoctorThemeId;
  return 'blue';
}

export function useDoctorTheme() {
  const [themeId, setThemeId] = useState<DoctorThemeId>(() => readStoredTheme());

  useEffect(() => {
    const onThemeChange = () => setThemeId(readStoredTheme());
    window.addEventListener(CHANGE_EVENT, onThemeChange);
    window.addEventListener('storage', onThemeChange);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onThemeChange);
      window.removeEventListener('storage', onThemeChange);
    };
  }, []);

  const setDoctorTheme = useCallback((next: DoctorThemeId) => {
    window.localStorage.setItem(STORAGE_KEY, next);
    setThemeId(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return {
    themeId,
    theme: DOCTOR_THEMES[themeId],
    setDoctorTheme,
  };
}
