import type {
  AppearanceSettings,
  DensityStyle,
  FontPairingId,
  RadiusStyle,
  SurfaceStyle,
  ThemeMode,
  ThemePresetId,
} from '../types/finance';

export const APPEARANCE_STORAGE_KEY = 'gestao_financeira_appearance';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  presetId: 'classic_blue',
  accentColor: '#2563EB',
  fontPairing: 'jakarta',
  surfaceStyle: 'default',
  radiusStyle: 'rounded',
  density: 'comfortable',
};

export interface ThemePresetDefinition {
  id: Exclude<ThemePresetId, 'custom'>;
  name: string;
  description: string;
  theme: ThemeMode;
  appearance: AppearanceSettings;
  previewBg: string;
  previewCard: string;
  previewText: string;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'classic_blue',
    name: 'Azul Clássico',
    description: 'Visual limpo e equilibrado para o controle financeiro diário.',
    theme: 'light',
    appearance: {
      presetId: 'classic_blue',
      accentColor: '#2563EB',
      fontPairing: 'jakarta',
      surfaceStyle: 'default',
      radiusStyle: 'rounded',
      density: 'comfortable',
    },
    previewBg: '#F5F7FA',
    previewCard: '#FFFFFF',
    previewText: '#0F172A',
  },
  {
    id: 'emerald_exec',
    name: 'Esmeralda Executivo',
    description: 'Foco em clareza patrimonial com acento verde financeiro.',
    theme: 'light',
    appearance: {
      presetId: 'emerald_exec',
      accentColor: '#059669',
      fontPairing: 'manrope',
      surfaceStyle: 'crisp',
      radiusStyle: 'rounded',
      density: 'comfortable',
    },
    previewBg: '#F8FAFC',
    previewCard: '#FFFFFF',
    previewText: '#0F172A',
  },
  {
    id: 'amber_warm',
    name: 'Âmbar Editorial',
    description: 'Papel quente e títulos editoriais para leitura confortável.',
    theme: 'light',
    appearance: {
      presetId: 'amber_warm',
      accentColor: '#D97706',
      fontPairing: 'fraunces_jakarta',
      surfaceStyle: 'warm',
      radiusStyle: 'soft',
      density: 'spacious',
    },
    previewBg: '#FAF7F2',
    previewCard: '#FFFFFF',
    previewText: '#1C1917',
  },
  {
    id: 'ocean_deep',
    name: 'Oceano Noturno',
    description: 'Modo escuro profundo com azul ciano de alto contraste.',
    theme: 'dark',
    appearance: {
      presetId: 'ocean_deep',
      accentColor: '#0284C7',
      fontPairing: 'dm_sans',
      surfaceStyle: 'default',
      radiusStyle: 'soft',
      density: 'comfortable',
    },
    previewBg: '#0B1120',
    previewCard: '#0F172A',
    previewText: '#F8FAFC',
  },
  {
    id: 'slate_editorial',
    name: 'Grafite Minimal',
    description: 'Cantos retos e modo compacto para máxima densidade de dados.',
    theme: 'dark',
    appearance: {
      presetId: 'slate_editorial',
      accentColor: '#6366F1',
      fontPairing: 'outfit',
      surfaceStyle: 'slate',
      radiusStyle: 'sharp',
      density: 'compact',
    },
    previewBg: '#090D16',
    previewCard: '#111827',
    previewText: '#F1F5F9',
  },
  {
    id: 'plum_studio',
    name: 'Rubi Sofisticado',
    description: 'Contraste vibrante em bordô com superfícies suaves.',
    theme: 'light',
    appearance: {
      presetId: 'plum_studio',
      accentColor: '#BE123C',
      fontPairing: 'manrope',
      surfaceStyle: 'warm',
      radiusStyle: 'soft',
      density: 'comfortable',
    },
    previewBg: '#FAF7F7',
    previewCard: '#FFFFFF',
    previewText: '#1E1B1E',
  },
];

export const ACCENT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Azul Royal', hex: '#2563EB' },
  { label: 'Esmeralda', hex: '#059669' },
  { label: 'Azul Oceano', hex: '#0284C7' },
  { label: 'Índigo', hex: '#4F46E5' },
  { label: 'Violeta', hex: '#7C3AED' },
  { label: 'Âmbar', hex: '#D97706' },
  { label: 'Rubi', hex: '#BE123C' },
  { label: 'Petroleo', hex: '#0F766E' },
];

export const FONT_PAIRINGS: Array<{
  id: FontPairingId;
  name: string;
  description: string;
  sansStack: string;
  headingStack: string;
  monoStack: string;
}> = [
  {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    description: 'Geométrica moderna, nítida e altamente legível.',
    sansStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'manrope',
    name: 'Manrope + JetBrains Mono',
    description: 'Precisa para planilhas, tabelas e números financeiros.',
    sansStack: '"Manrope", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Manrope", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'dm_sans',
    name: 'DM Sans + IBM Plex Mono',
    description: 'Proporção equilibrada e traço suave para telas longas.',
    sansStack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    description: 'Contemporânea e limpa, ótima para painéis e metas.',
    sansStack: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'fraunces_jakarta',
    name: 'Fraunces + Jakarta',
    description: 'Títulos com serifa editorial e dados em fonte limpa.',
    sansStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Fraunces", Georgia, serif',
    monoStack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  },
];

export const SURFACE_OPTIONS: Array<{
  id: SurfaceStyle;
  label: string;
  description: string;
  lightBg: string;
  darkBg: string;
}> = [
  {
    id: 'default',
    label: 'Padrão Neutro',
    description: 'Cinza frio suave no claro e azul-marinho no escuro.',
    lightBg: '#F5F7FA',
    darkBg: '#0B1120',
  },
  {
    id: 'crisp',
    label: 'Branco Puro / Preto',
    description: 'Contraste máximo com fundo mais claro e limpo.',
    lightBg: '#F8FAFC',
    darkBg: '#060A14',
  },
  {
    id: 'warm',
    label: 'Papel Quente',
    description: 'Tom creme suave que reduz o cansaço visual.',
    lightBg: '#FAF7F2',
    darkBg: '#12100E',
  },
  {
    id: 'slate',
    label: 'Ardósia',
    description: 'Superfície mineral discreta de escritório.',
    lightBg: '#EEF2F6',
    darkBg: '#090D16',
  },
];

export const RADIUS_OPTIONS: Array<{
  id: RadiusStyle;
  label: string;
  cardPx: string;
  controlPx: string;
}> = [
  { id: 'sharp', label: 'Reto', cardPx: '6px', controlPx: '5px' },
  { id: 'rounded', label: 'Padrão', cardPx: '12px', controlPx: '8px' },
  { id: 'soft', label: 'Suave', cardPx: '18px', controlPx: '12px' },
];

export const DENSITY_OPTIONS: Array<{
  id: DensityStyle;
  label: string;
  description: string;
  mainPad: string;
}> = [
  { id: 'compact', label: 'Compacto', description: 'Mais informações visíveis na tela', mainPad: '1rem' },
  { id: 'comfortable', label: 'Padrão', description: 'Equilíbrio ideal entre espaço e foco', mainPad: '1.5rem' },
  { id: 'spacious', label: 'Confortável', description: 'Respiro amplo entre cartões', mainPad: '2rem' },
];

function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1D4ED8';
  const r = Math.max(0, Math.round(Number.parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(Number.parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(Number.parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(37, 99, 235, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function sanitizeAppearance(raw?: Partial<AppearanceSettings> | null): AppearanceSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_APPEARANCE;

  const validPresets: ThemePresetId[] = [
    'classic_blue',
    'emerald_exec',
    'ocean_deep',
    'amber_warm',
    'slate_editorial',
    'plum_studio',
    'custom',
  ];
  const validFonts: FontPairingId[] = ['jakarta', 'dm_sans', 'manrope', 'outfit', 'fraunces_jakarta'];
  const validSurfaces: SurfaceStyle[] = ['default', 'warm', 'crisp', 'slate'];
  const validRadii: RadiusStyle[] = ['sharp', 'rounded', 'soft'];
  const validDensities: DensityStyle[] = ['compact', 'comfortable', 'spacious'];

  return {
    presetId: validPresets.includes(raw.presetId as ThemePresetId)
      ? (raw.presetId as ThemePresetId)
      : DEFAULT_APPEARANCE.presetId,
    accentColor:
      typeof raw.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accentColor)
        ? raw.accentColor
        : DEFAULT_APPEARANCE.accentColor,
    fontPairing: validFonts.includes(raw.fontPairing as FontPairingId)
      ? (raw.fontPairing as FontPairingId)
      : DEFAULT_APPEARANCE.fontPairing,
    surfaceStyle: validSurfaces.includes(raw.surfaceStyle as SurfaceStyle)
      ? (raw.surfaceStyle as SurfaceStyle)
      : DEFAULT_APPEARANCE.surfaceStyle,
    radiusStyle: validRadii.includes(raw.radiusStyle as RadiusStyle)
      ? (raw.radiusStyle as RadiusStyle)
      : DEFAULT_APPEARANCE.radiusStyle,
    density: validDensities.includes(raw.density as DensityStyle)
      ? (raw.density as DensityStyle)
      : DEFAULT_APPEARANCE.density,
  };
}

export function applyAppearanceToDocument(
  appearance: AppearanceSettings,
  themeMode: ThemeMode
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const font = FONT_PAIRINGS.find((f) => f.id === appearance.fontPairing) ?? FONT_PAIRINGS[0];
  const surface =
    SURFACE_OPTIONS.find((s) => s.id === appearance.surfaceStyle) ?? SURFACE_OPTIONS[0];
  const radius = RADIUS_OPTIONS.find((r) => r.id === appearance.radiusStyle) ?? RADIUS_OPTIONS[1];
  const density =
    DENSITY_OPTIONS.find((d) => d.id === appearance.density) ?? DENSITY_OPTIONS[1];

  root.style.setProperty('--gf-accent', appearance.accentColor);
  root.style.setProperty('--gf-accent-hover', darkenHex(appearance.accentColor, 0.14));
  root.style.setProperty('--gf-accent-soft', hexToRgba(appearance.accentColor, 0.11));
  root.style.setProperty('--gf-accent-soft-dark', hexToRgba(appearance.accentColor, 0.2));
  root.style.setProperty('--gf-font-sans', font.sansStack);
  root.style.setProperty('--gf-font-heading', font.headingStack);
  root.style.setProperty('--gf-font-mono', font.monoStack);
  root.style.setProperty('--gf-canvas-bg', themeMode === 'dark' ? surface.darkBg : surface.lightBg);
  root.style.setProperty('--gf-radius-card', radius.cardPx);
  root.style.setProperty('--gf-radius-control', radius.controlPx);
  root.style.setProperty('--gf-main-pad', density.mainPad);
  root.dataset.density = appearance.density;
  root.dataset.radius = appearance.radiusStyle;
}

export function readStoredAppearance(): AppearanceSettings {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    return sanitizeAppearance(JSON.parse(raw) as Partial<AppearanceSettings>);
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function writeStoredAppearance(appearance: AppearanceSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Ignore storage quota errors
  }
}
