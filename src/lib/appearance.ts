import type {
  AppearanceModePreference,
  AppearanceSettings,
  BorderVisibility,
  CardVisualStyle,
  ChartBarRadiusStyle,
  ChartPaletteId,
  ChartVisualStyle,
  DashboardLayoutMode,
  DashboardWidgetId,
  DensityStyle,
  FontPairingId,
  FontSizeScale,
  NavLayoutMode,
  RadiusStyle,
  SidebarMode,
  StudioAppearancePreferences,
  StudioRadiusStyle,
  StudioThemeId,
  SurfaceStyle,
  SurfaceTint,
  TableDensity,
  ThemeMode,
  ThemePresetId,
} from '../types/finance';

export const APPEARANCE_STORAGE_KEY = 'gestao_financeira_appearance';
export const STUDIO_STORAGE_KEY = 'gestao_financeira_ui_studio_v1';

export function getStudioStorageKey(uid?: string | null): string {
  return uid ? `${STUDIO_STORAGE_KEY}_${uid}` : STUDIO_STORAGE_KEY;
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  presetId: 'classic_blue',
  accentColor: '#2563EB',
  fontPairing: 'jakarta',
  surfaceStyle: 'default',
  radiusStyle: 'rounded',
  density: 'comfortable',
};

export const DEFAULT_DASHBOARD_WIDGET_ORDER: DashboardWidgetId[] = [
  'kpis',
  'cashflow',
  'category_breakdown',
  'recent_transactions',
  'accounts_summary',
  'invoices_budgets',
];

export const DASHBOARD_WIDGET_META: Record<
  DashboardWidgetId,
  { label: string; description: string }
> = {
  kpis: {
    label: 'Indicadores principais (KPIs)',
    description: 'Saldo em contas, receitas, despesas do mês e patrimônio líquido.',
  },
  cashflow: {
    label: 'Fluxo de caixa (6 meses)',
    description: 'Comparativo mensal de receitas versus despesas.',
  },
  category_breakdown: {
    label: 'Despesas por categoria',
    description: 'Gráfico e ranking das categorias que mais consomem no mês.',
  },
  recent_transactions: {
    label: 'Últimos lançamentos do mês',
    description: 'Tabela rápida com os lançamentos mais recentes e status.',
  },
  accounts_summary: {
    label: 'Saldos por conta',
    description: 'Resumo das suas contas financeiras ativas.',
  },
  invoices_budgets: {
    label: 'Faturas e orçamentos',
    description: 'Faturas de cartão em aberto e progresso de tetos mensais.',
  },
};

export interface ThemePalette {
  background: string;
  foreground: string;
  surface: string;
  surfaceSecondary: string;
  primary: string;
  secondary: string;
  muted: string;
  mutedForeground: string;
  border: string;
  input: string;
  success: string;
  danger: string;
  warning: string;
  charts: [string, string, string, string, string, string];
}

export interface StudioThemeDefinition {
  id: StudioThemeId;
  name: string;
  tagline: string;
  preferredMode: ThemeMode;
  recommendedFont: FontPairingId;
  recommendedCardStyle: CardVisualStyle;
  light: ThemePalette;
  dark: ThemePalette;
}

export const STUDIO_THEMES: StudioThemeDefinition[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    tagline: 'Escuro, azul refinado e visual fintech contemporâneo.',
    preferredMode: 'dark',
    recommendedFont: 'jakarta',
    recommendedCardStyle: 'classic',
    light: {
      background: '#F1F5FB',
      foreground: '#0B1324',
      surface: '#FFFFFF',
      surfaceSecondary: '#E8EEF8',
      primary: '#2563EB',
      secondary: '#E2E8F0',
      muted: '#E8EEF5',
      mutedForeground: '#475569',
      border: '#D5DFEE',
      input: '#FFFFFF',
      success: '#16A34A',
      danger: '#DC2626',
      warning: '#D97706',
      charts: ['#2563EB', '#16A34A', '#DC2626', '#0EA5E9', '#6366F1', '#D97706'],
    },
    dark: {
      background: '#070D1A',
      foreground: '#F1F5F9',
      surface: '#0E172A',
      surfaceSecondary: '#15223B',
      primary: '#3B82F6',
      secondary: '#1E293B',
      muted: '#17233B',
      mutedForeground: '#94A3B8',
      border: '#1F304D',
      input: '#111C33',
      success: '#22C55E',
      danger: '#EF4444',
      warning: '#F59E0B',
      charts: ['#3B82F6', '#22C55E', '#EF4444', '#38BDF8', '#818CF8', '#F59E0B'],
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    tagline: 'Cinza neutro, minimalista e de alta precisão.',
    preferredMode: 'dark',
    recommendedFont: 'manrope',
    recommendedCardStyle: 'flat',
    light: {
      background: '#F4F4F5',
      foreground: '#18181B',
      surface: '#FFFFFF',
      surfaceSecondary: '#ECECEF',
      primary: '#3F3F46',
      secondary: '#E4E4E7',
      muted: '#E4E4E7',
      mutedForeground: '#52525B',
      border: '#D4D4D8',
      input: '#FFFFFF',
      success: '#15803D',
      danger: '#DC2626',
      warning: '#CA8A04',
      charts: ['#3F3F46', '#16A34A', '#DC2626', '#71717A', '#0284C7', '#D97706'],
    },
    dark: {
      background: '#0D0E11',
      foreground: '#F4F4F5',
      surface: '#15171C',
      surfaceSecondary: '#1E2028',
      primary: '#6366F1',
      secondary: '#27272A',
      muted: '#20222A',
      mutedForeground: '#A1A1AA',
      border: '#2A2D37',
      input: '#191B22',
      success: '#22C55E',
      danger: '#F87171',
      warning: '#FBBF24',
      charts: ['#6366F1', '#22C55E', '#F87171', '#A1A1AA', '#38BDF8', '#FBBF24'],
    },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    tagline: 'Verde financeiro moderno com foco patrimonial.',
    preferredMode: 'light',
    recommendedFont: 'manrope',
    recommendedCardStyle: 'soft',
    light: {
      background: '#F3F8F6',
      foreground: '#0C1F17',
      surface: '#FFFFFF',
      surfaceSecondary: '#E9F3EE',
      primary: '#059669',
      secondary: '#DCEEE6',
      muted: '#E6F1EC',
      mutedForeground: '#416153',
      border: '#CBE0D6',
      input: '#FFFFFF',
      success: '#059669',
      danger: '#DC2626',
      warning: '#D97706',
      charts: ['#059669', '#0D9488', '#DC2626', '#0284C7', '#65A30D', '#D97706'],
    },
    dark: {
      background: '#06130E',
      foreground: '#ECFDF5',
      surface: '#0C1F17',
      surfaceSecondary: '#132D22',
      primary: '#10B981',
      secondary: '#17362A',
      muted: '#122A20',
      mutedForeground: '#8BB5A3',
      border: '#1D4031',
      input: '#0F261D',
      success: '#34D399',
      danger: '#F87171',
      warning: '#FBBF24',
      charts: ['#10B981', '#34D399', '#F87171', '#2DD4BF', '#38BDF8', '#FBBF24'],
    },
  },
  {
    id: 'violet',
    name: 'Violet',
    tagline: 'Violeta contemporâneo com superfícies equilibradas.',
    preferredMode: 'dark',
    recommendedFont: 'outfit',
    recommendedCardStyle: 'soft',
    light: {
      background: '#F6F4FA',
      foreground: '#19132B',
      surface: '#FFFFFF',
      surfaceSecondary: '#EFEAF8',
      primary: '#7C3AED',
      secondary: '#E7E0F5',
      muted: '#ECE7F7',
      mutedForeground: '#5B4F78',
      border: '#DDD3F2',
      input: '#FFFFFF',
      success: '#16A34A',
      danger: '#E11D48',
      warning: '#D97706',
      charts: ['#7C3AED', '#16A34A', '#E11D48', '#2563EB', '#EC4899', '#D97706'],
    },
    dark: {
      background: '#0D0917',
      foreground: '#F5F3FF',
      surface: '#161026',
      surfaceSecondary: '#201836',
      primary: '#8B5CF6',
      secondary: '#2A2044',
      muted: '#211937',
      mutedForeground: '#A699C4',
      border: '#322652',
      input: '#1B142E',
      success: '#22C55E',
      danger: '#FB7185',
      warning: '#FBBF24',
      charts: ['#8B5CF6', '#22C55E', '#FB7185', '#38BDF8', '#F472B6', '#FBBF24'],
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    tagline: 'Azul profundo elegante para leitura contínua.',
    preferredMode: 'dark',
    recommendedFont: 'dm_sans',
    recommendedCardStyle: 'elevated',
    light: {
      background: '#F0F7FA',
      foreground: '#091E2C',
      surface: '#FFFFFF',
      surfaceSecondary: '#E4F1F7',
      primary: '#0284C7',
      secondary: '#D9ECF5',
      muted: '#E3EFF5',
      mutedForeground: '#3E5E72',
      border: '#C7E0EC',
      input: '#FFFFFF',
      success: '#16A34A',
      danger: '#DC2626',
      warning: '#D97706',
      charts: ['#0284C7', '#16A34A', '#DC2626', '#0D9488', '#2563EB', '#D97706'],
    },
    dark: {
      background: '#06131F',
      foreground: '#F0F9FF',
      surface: '#0B1E30',
      surfaceSecondary: '#112B42',
      primary: '#0EA5E9',
      secondary: '#163550',
      muted: '#10283D',
      mutedForeground: '#8AB0CC',
      border: '#1B3D5C',
      input: '#0E2438',
      success: '#22C55E',
      danger: '#F87171',
      warning: '#FBBF24',
      charts: ['#0EA5E9', '#22C55E', '#F87171', '#2DD4BF', '#60A5FA', '#FBBF24'],
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    tagline: 'Claro, suave e minimalista como papel editorial.',
    preferredMode: 'light',
    recommendedFont: 'fraunces_jakarta',
    recommendedCardStyle: 'flat',
    light: {
      background: '#FAF7F2',
      foreground: '#1C1917',
      surface: '#FFFDF9',
      surfaceSecondary: '#F3EDE3',
      primary: '#B45309',
      secondary: '#EBE3D5',
      muted: '#EFE8DC',
      mutedForeground: '#57534E',
      border: '#E2D8C8',
      input: '#FFFFFF',
      success: '#15803D',
      danger: '#B91C1C',
      warning: '#B45309',
      charts: ['#B45309', '#15803D', '#B91C1C', '#0F766E', '#4F46E5', '#D97706'],
    },
    dark: {
      background: '#14110E',
      foreground: '#F5F1EA',
      surface: '#1D1915',
      surfaceSecondary: '#27221C',
      primary: '#D97706',
      secondary: '#302921',
      muted: '#28221C',
      mutedForeground: '#B0A699',
      border: '#383027',
      input: '#211D18',
      success: '#22C55E',
      danger: '#F87171',
      warning: '#FBBF24',
      charts: ['#D97706', '#22C55E', '#F87171', '#2DD4BF', '#818CF8', '#FBBF24'],
    },
  },
  {
    id: 'classic',
    name: 'Classic',
    tagline: 'Azul tradicional, limpo e profissional.',
    preferredMode: 'light',
    recommendedFont: 'jakarta',
    recommendedCardStyle: 'classic',
    light: {
      background: '#F5F7FA',
      foreground: '#0F172A',
      surface: '#FFFFFF',
      surfaceSecondary: '#F1F5F9',
      primary: '#2563EB',
      secondary: '#E2E8F0',
      muted: '#E2E8F0',
      mutedForeground: '#475569',
      border: '#E2E8F0',
      input: '#FFFFFF',
      success: '#16A34A',
      danger: '#DC2626',
      warning: '#D97706',
      charts: ['#2563EB', '#16A34A', '#DC2626', '#0284C7', '#7C3AED', '#D97706'],
    },
    dark: {
      background: '#0B1120',
      foreground: '#F8FAFC',
      surface: '#0F172A',
      surfaceSecondary: '#1E293B',
      primary: '#3B82F6',
      secondary: '#1E293B',
      muted: '#1E293B',
      mutedForeground: '#94A3B8',
      border: '#1E293B',
      input: '#172033',
      success: '#22C55E',
      danger: '#EF4444',
      warning: '#F59E0B',
      charts: ['#3B82F6', '#22C55E', '#EF4444', '#38BDF8', '#A78BFA', '#F59E0B'],
    },
  },
  {
    id: 'high_contrast',
    name: 'High Contrast',
    tagline: 'Contraste máximo e máxima legibilidade WCAG.',
    preferredMode: 'light',
    recommendedFont: 'jakarta',
    recommendedCardStyle: 'classic',
    light: {
      background: '#FFFFFF',
      foreground: '#000000',
      surface: '#FFFFFF',
      surfaceSecondary: '#F3F4F6',
      primary: '#0047CC',
      secondary: '#E5E7EB',
      muted: '#E5E7EB',
      mutedForeground: '#1F2937',
      border: '#111827',
      input: '#FFFFFF',
      success: '#006E2E',
      danger: '#B3001B',
      warning: '#92400E',
      charts: ['#0047CC', '#006E2E', '#B3001B', '#6D28D9', '#0E7490', '#92400E'],
    },
    dark: {
      background: '#000000',
      foreground: '#FFFFFF',
      surface: '#0A0A0A',
      surfaceSecondary: '#171717',
      primary: '#60A5FA',
      secondary: '#262626',
      muted: '#1F1F1F',
      mutedForeground: '#E5E5E5',
      border: '#D4D4D4',
      input: '#0F0F0F',
      success: '#4ADE80',
      danger: '#FF6B6B',
      warning: '#FCD34D',
      charts: ['#60A5FA', '#4ADE80', '#FF6B6B', '#C084FC', '#22D3EE', '#FCD34D'],
    },
  },
];

export const DEFAULT_STUDIO_APPEARANCE: StudioAppearancePreferences = {
  appearanceMode: 'light',
  themeId: 'classic',
  accentColor: '#2563EB',
  useCustomAccent: false,
  cardStyle: 'classic',
  shadowIntensity: 35,
  borderVisibility: 'standard',
  surfaceTint: 'theme',
  radiusStyle: 'rounded',
  fontPairing: 'jakarta',
  fontSizeScale: 'base',
  density: 'comfortable',
  navigation: {
    sidebarMode: 'expanded',
    showCollapsedLabels: false,
    layoutMode: 'sidebar',
  },
  dashboard: {
    layoutMode: 'complete',
    widgetOrder: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
    hiddenWidgets: [],
  },
  charts: {
    style: 'classic',
    palette: 'financial',
    lineWidth: 2,
    barRadius: 'soft',
    showLegend: true,
    showGrid: true,
  },
  tables: {
    density: 'standard',
    showDividers: true,
    hoverHighlight: true,
    zebraStriping: false,
  },
  accessibility: {
    highContrast: false,
    enlargedText: false,
    reduceMotion: false,
    strongFocus: false,
  },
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
    name: 'Classic',
    description: 'Azul tradicional e profissional para o controle financeiro diário.',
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
    name: 'Emerald',
    description: 'Verde financeiro moderno e claro para clareza patrimonial.',
    theme: 'light',
    appearance: {
      presetId: 'emerald_exec',
      accentColor: '#059669',
      fontPairing: 'manrope',
      surfaceStyle: 'crisp',
      radiusStyle: 'rounded',
      density: 'comfortable',
    },
    previewBg: '#F3F8F6',
    previewCard: '#FFFFFF',
    previewText: '#0C1F17',
  },
  {
    id: 'amber_warm',
    name: 'Paper',
    description: 'Claro suave com leitura editorial confortável.',
    theme: 'light',
    appearance: {
      presetId: 'amber_warm',
      accentColor: '#B45309',
      fontPairing: 'fraunces_jakarta',
      surfaceStyle: 'warm',
      radiusStyle: 'soft',
      density: 'spacious',
    },
    previewBg: '#FAF7F2',
    previewCard: '#FFFDF9',
    previewText: '#1C1917',
  },
  {
    id: 'ocean_deep',
    name: 'Ocean',
    description: 'Azul profundo e elegante de alto contraste.',
    theme: 'dark',
    appearance: {
      presetId: 'ocean_deep',
      accentColor: '#0EA5E9',
      fontPairing: 'dm_sans',
      surfaceStyle: 'default',
      radiusStyle: 'soft',
      density: 'comfortable',
    },
    previewBg: '#06131F',
    previewCard: '#0B1E30',
    previewText: '#F0F9FF',
  },
  {
    id: 'slate_editorial',
    name: 'Graphite',
    description: 'Neutro e minimalista para máxima densidade de dados.',
    theme: 'dark',
    appearance: {
      presetId: 'slate_editorial',
      accentColor: '#6366F1',
      fontPairing: 'manrope',
      surfaceStyle: 'slate',
      radiusStyle: 'sharp',
      density: 'compact',
    },
    previewBg: '#0D0E11',
    previewCard: '#15171C',
    previewText: '#F4F4F5',
  },
  {
    id: 'plum_studio',
    name: 'Violet',
    description: 'Violeta contemporâneo com contraste equilibrado.',
    theme: 'dark',
    appearance: {
      presetId: 'plum_studio',
      accentColor: '#8B5CF6',
      fontPairing: 'outfit',
      surfaceStyle: 'default',
      radiusStyle: 'soft',
      density: 'comfortable',
    },
    previewBg: '#0D0917',
    previewCard: '#161026',
    previewText: '#F5F3FF',
  },
];

export const ACCENT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Azul Royal', hex: '#2563EB' },
  { label: 'Azul Claro', hex: '#3B82F6' },
  { label: 'Azul Oceano', hex: '#0284C7' },
  { label: 'Petróleo', hex: '#0F766E' },
  { label: 'Turquesa', hex: '#0D9488' },
  { label: 'Esmeralda', hex: '#059669' },
  { label: 'Verde', hex: '#16A34A' },
  { label: 'Amarelo Ouro', hex: '#CA8A04' },
  { label: 'Âmbar', hex: '#D97706' },
  { label: 'Laranja', hex: '#EA580C' },
  { label: 'Vermelho', hex: '#DC2626' },
  { label: 'Rubi', hex: '#BE123C' },
  { label: 'Rosa', hex: '#DB2777' },
  { label: 'Violeta', hex: '#7C3AED' },
  { label: 'Índigo', hex: '#4F46E5' },
  { label: 'Grafite', hex: '#3F3F46' },
];

export const FONT_PAIRINGS: Array<{
  id: FontPairingId;
  name: string;
  shortLabel: string;
  description: string;
  sansStack: string;
  headingStack: string;
  monoStack: string;
}> = [
  {
    id: 'jakarta',
    name: 'Fonte Padrão (Plus Jakarta Sans)',
    shortLabel: 'Padrão',
    description: 'Geométrica moderna, equilibrada e altamente legível.',
    sansStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'outfit',
    name: 'Fonte Moderna (Outfit)',
    shortLabel: 'Moderna',
    description: 'Visual contemporâneo e limpo para painéis e metas.',
    sansStack: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'manrope',
    name: 'Fonte Compacta (Manrope + Mono)',
    shortLabel: 'Compacta',
    description: 'Ótima eficiência horizontal para tabelas e valores.',
    sansStack: '"Manrope", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Manrope", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'dm_sans',
    name: 'Leitura Suave (DM Sans)',
    shortLabel: 'Suave',
    description: 'Proporção confortável para sessões longas de análise.',
    sansStack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    monoStack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'fraunces_jakarta',
    name: 'Editorial (Fraunces + Jakarta)',
    shortLabel: 'Editorial',
    description: 'Títulos com serifa elegante e dados numéricos nítidos.',
    sansStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    headingStack: '"Fraunces", Georgia, serif',
    monoStack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  },
];

export const FONT_SIZE_OPTIONS: Array<{
  id: FontSizeScale;
  label: string;
  px: string;
}> = [
  { id: 'sm', label: 'Pequeno', px: '14.5px' },
  { id: 'base', label: 'Padrão', px: '16px' },
  { id: 'lg', label: 'Grande', px: '17.25px' },
  { id: 'xl', label: 'Extra grande', px: '18.5px' },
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
    description: 'Contraste máximo com fundo mais limpo.',
    lightBg: '#F8FAFC',
    darkBg: '#060A14',
  },
  {
    id: 'warm',
    label: 'Papel Quente',
    description: 'Tom creme suave que reduz o cansaço visual.',
    lightBg: '#FAF7F2',
    darkBg: '#14110E',
  },
  {
    id: 'slate',
    label: 'Ardósia',
    description: 'Superfície mineral discreta.',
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

export const STUDIO_RADIUS_OPTIONS: Array<{
  id: StudioRadiusStyle;
  label: string;
  cardPx: string;
  controlPx: string;
  pillPx: string;
}> = [
  { id: 'square', label: 'Quadrado', cardPx: '4px', controlPx: '4px', pillPx: '4px' },
  { id: 'soft', label: 'Suave', cardPx: '10px', controlPx: '8px', pillPx: '8px' },
  { id: 'rounded', label: 'Arredondado', cardPx: '14px', controlPx: '10px', pillPx: '10px' },
  {
    id: 'extra_rounded',
    label: 'Extra arredondado',
    cardPx: '22px',
    controlPx: '14px',
    pillPx: '16px',
  },
];

export const DENSITY_OPTIONS: Array<{
  id: DensityStyle;
  label: string;
  description: string;
  mainPad: string;
  cardPad: string;
  gap: string;
}> = [
  {
    id: 'compact',
    label: 'Compacto',
    description: 'Mais informações visíveis na tela',
    mainPad: '1rem',
    cardPad: '0.95rem',
    gap: '0.875rem',
  },
  {
    id: 'comfortable',
    label: 'Confortável',
    description: 'Equilíbrio ideal entre espaço e foco',
    mainPad: '1.5rem',
    cardPad: '1.25rem',
    gap: '1.25rem',
  },
  {
    id: 'spacious',
    label: 'Espaçado',
    description: 'Respiro amplo entre cartões e seções',
    mainPad: '2.125rem',
    cardPad: '1.5rem',
    gap: '1.75rem',
  },
];

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeHexInput(value: string): string | null {
  const trimmed = value.trim();
  const prefixed = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(prefixed)) {
    return prefixed.toUpperCase();
  }
  return null;
}

export function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1D4ED8';
  const r = Math.max(0, Math.round(Number.parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(Number.parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(Number.parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function lightenHex(hex: string, amount = 0.18): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#60A5FA';
  const r = Math.min(255, Math.round(Number.parseInt(clean.slice(0, 2), 16) + (255 - Number.parseInt(clean.slice(0, 2), 16)) * amount));
  const g = Math.min(255, Math.round(Number.parseInt(clean.slice(2, 4), 16) + (255 - Number.parseInt(clean.slice(2, 4), 16)) * amount));
  const b = Math.min(255, Math.round(Number.parseInt(clean.slice(4, 6), 16) + (255 - Number.parseInt(clean.slice(4, 6), 16)) * amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(37, 99, 235, ${alpha})`;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getContrastForeground(hex: string): '#FFFFFF' | '#0F172A' {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return luminance > 0.45 ? '#0F172A' : '#FFFFFF';
}

export function resolveEffectiveThemeMode(
  mode: AppearanceModePreference,
  osPrefersDark = false
): ThemeMode {
  if (mode === 'auto') return osPrefersDark ? 'dark' : 'light';
  return mode;
}

export function getStudioThemeDefinition(themeId: StudioThemeId): StudioThemeDefinition {
  return STUDIO_THEMES.find((t) => t.id === themeId) ?? STUDIO_THEMES[6]; // fallback to classic
}

export function applyThemeSelection(
  current: StudioAppearancePreferences,
  themeId: StudioThemeId
): StudioAppearancePreferences {
  const def = getStudioThemeDefinition(themeId);
  const targetMode =
    current.appearanceMode === 'auto' ? 'auto' : def.preferredMode;
  const effectiveMode = resolveEffectiveThemeMode(targetMode, false);
  const palette = effectiveMode === 'dark' ? def.dark : def.light;
  return {
    ...current,
    themeId,
    appearanceMode: targetMode,
    accentColor: palette.primary,
    useCustomAccent: false,
    fontPairing: def.recommendedFont,
    cardStyle: def.recommendedCardStyle,
    surfaceTint: 'theme',
  };
}

export interface ResolvedDesignTokens {
  effectiveMode: ThemeMode;
  background: string;
  foreground: string;
  surface: string;
  surfaceSecondary: string;
  primary: string;
  primaryHover: string;
  primaryForeground: '#FFFFFF' | '#0F172A';
  primarySoft: string;
  primarySoftStrong: string;
  secondary: string;
  muted: string;
  mutedForeground: string;
  border: string;
  input: string;
  focus: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  charts: [string, string, string, string, string, string];
  incomeColor: string;
  expenseColor: string;
  netColor: string;
  gridColor: string;
  barRadiusPx: number;
}

const SURFACE_TINT_OVERRIDES: Record<
  Exclude<SurfaceTint, 'theme'>,
  {
    light: { bg: string; surface: string; secondary: string; border: string };
    dark: { bg: string; surface: string; secondary: string; border: string };
  }
> = {
  neutral: {
    light: { bg: '#F5F7FA', surface: '#FFFFFF', secondary: '#F1F5F9', border: '#E2E8F0' },
    dark: { bg: '#0B1120', surface: '#0F172A', secondary: '#1E293B', border: '#1E293B' },
  },
  warm: {
    light: { bg: '#FAF7F2', surface: '#FFFDF9', secondary: '#F3EDE3', border: '#E5DDD0' },
    dark: { bg: '#14110E', surface: '#1D1915', secondary: '#27221C', border: '#362E25' },
  },
  slate: {
    light: { bg: '#EEF2F6', surface: '#F8FAFC', secondary: '#E2E8F0', border: '#CBD5E1' },
    dark: { bg: '#090D16', surface: '#111827', secondary: '#1F2937', border: '#2A3446' },
  },
  pure: {
    light: { bg: '#FFFFFF', surface: '#FFFFFF', secondary: '#F8FAFC', border: '#E2E8F0' },
    dark: { bg: '#030712', surface: '#0B0F1A', secondary: '#151B2B', border: '#222A3E' },
  },
};

export function resolveDesignTokens(
  studio: StudioAppearancePreferences,
  osPrefersDark = false
): ResolvedDesignTokens {
  const effectiveMode = resolveEffectiveThemeMode(studio.appearanceMode, osPrefersDark);
  const themeDef = getStudioThemeDefinition(
    studio.accessibility.highContrast ? 'high_contrast' : studio.themeId
  );
  const base = effectiveMode === 'dark' ? themeDef.dark : themeDef.light;

  let background = base.background;
  let surface = base.surface;
  let surfaceSecondary = base.surfaceSecondary;
  let border = base.border;

  if (!studio.accessibility.highContrast && studio.surfaceTint !== 'theme') {
    const tint = SURFACE_TINT_OVERRIDES[studio.surfaceTint][effectiveMode];
    background = tint.bg;
    surface = tint.surface;
    surfaceSecondary = tint.secondary;
    border = tint.border;
  }

  // Card style nuance on surface contrast
  if (!studio.accessibility.highContrast && studio.cardStyle === 'soft') {
    surface = effectiveMode === 'dark' ? lightenHex(surface, 0.03) : '#FFFFFF';
  } else if (!studio.accessibility.highContrast && studio.cardStyle === 'flat') {
    surfaceSecondary = background;
  }

  // Border visibility adjustment
  if (studio.accessibility.highContrast) {
    border = effectiveMode === 'dark' ? '#E5E5E5' : '#111827';
  } else if (studio.borderVisibility === 'hidden') {
    border = 'transparent';
  } else if (studio.borderVisibility === 'subtle') {
    border = effectiveMode === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)';
  } else if (studio.borderVisibility === 'strong') {
    border = effectiveMode === 'dark' ? '#475569' : '#94A3B8';
  }

  const primary = studio.useCustomAccent && isValidHexColor(studio.accentColor)
    ? studio.accentColor
    : base.primary;
  const primaryHover =
    effectiveMode === 'dark' ? lightenHex(primary, 0.12) : darkenHex(primary, 0.14);
  const primaryForeground = getContrastForeground(primary);
  const focus = studio.accessibility.strongFocus
    ? effectiveMode === 'dark'
      ? '#FACC15'
      : '#0F172A'
    : primary;

  // Chart palette resolution
  let charts: [string, string, string, string, string, string] = [...base.charts];
  if (studio.charts.palette === 'theme') {
    charts = [
      primary,
      base.success,
      base.danger,
      lightenHex(primary, 0.25),
      darkenHex(primary, 0.2),
      base.warning,
    ];
  } else if (studio.charts.palette === 'vibrant') {
    charts = ['#3B82F6', '#10B981', '#F43F5E', '#8B5CF6', '#06B6D4', '#F59E0B'];
  } else if (studio.charts.palette === 'monochrome') {
    charts = [
      primary,
      lightenHex(primary, 0.22),
      darkenHex(primary, 0.22),
      lightenHex(primary, 0.42),
      darkenHex(primary, 0.38),
      base.mutedForeground,
    ];
  }

  const incomeColor =
    studio.charts.palette === 'monochrome'
      ? primary
      : studio.charts.palette === 'vibrant'
        ? '#10B981'
        : base.success;
  const expenseColor =
    studio.charts.palette === 'monochrome'
      ? base.mutedForeground
      : studio.charts.palette === 'vibrant'
        ? '#F43F5E'
        : base.danger;
  const netColor = primary;

  const gridColor =
    studio.charts.style === 'minimal'
      ? effectiveMode === 'dark'
        ? 'rgba(148,163,184,0.12)'
        : 'rgba(100,116,139,0.12)'
      : effectiveMode === 'dark'
        ? 'rgba(148,163,184,0.2)'
        : 'rgba(148,163,184,0.32)';

  const barRadiusPx =
    studio.charts.barRadius === 'sharp'
      ? 0
      : studio.charts.barRadius === 'rounded'
        ? 8
        : 4;

  return {
    effectiveMode,
    background,
    foreground: base.foreground,
    surface,
    surfaceSecondary,
    primary,
    primaryHover,
    primaryForeground,
    primarySoft: hexToRgba(primary, effectiveMode === 'dark' ? 0.2 : 0.11),
    primarySoftStrong: hexToRgba(primary, effectiveMode === 'dark' ? 0.28 : 0.17),
    secondary: base.secondary,
    muted: base.muted,
    mutedForeground: base.mutedForeground,
    border,
    input: base.input,
    focus,
    success: base.success,
    successSoft: hexToRgba(base.success, effectiveMode === 'dark' ? 0.18 : 0.1),
    danger: base.danger,
    dangerSoft: hexToRgba(base.danger, effectiveMode === 'dark' ? 0.18 : 0.1),
    warning: base.warning,
    warningSoft: hexToRgba(base.warning, effectiveMode === 'dark' ? 0.18 : 0.11),
    charts,
    incomeColor,
    expenseColor,
    netColor,
    gridColor,
    barRadiusPx,
  };
}

export function sanitizeStudioAppearance(
  raw?: Partial<StudioAppearancePreferences> | null
): StudioAppearancePreferences {
  if (!raw || typeof raw !== 'object') return DEFAULT_STUDIO_APPEARANCE;

  const validModes: AppearanceModePreference[] = ['light', 'dark', 'auto'];
  const validThemes: StudioThemeId[] = [
    'midnight',
    'graphite',
    'emerald',
    'violet',
    'ocean',
    'paper',
    'classic',
    'high_contrast',
  ];
  const validCardStyles: CardVisualStyle[] = ['classic', 'soft', 'flat', 'elevated'];
  const validBorders: BorderVisibility[] = ['hidden', 'subtle', 'standard', 'strong'];
  const validTints: SurfaceTint[] = ['theme', 'neutral', 'warm', 'slate', 'pure'];
  const validRadii: StudioRadiusStyle[] = ['square', 'soft', 'rounded', 'extra_rounded'];
  const validFonts: FontPairingId[] = [
    'jakarta',
    'dm_sans',
    'manrope',
    'outfit',
    'fraunces_jakarta',
  ];
  const validFontSizes: FontSizeScale[] = ['sm', 'base', 'lg', 'xl'];
  const validDensities: DensityStyle[] = ['compact', 'comfortable', 'spacious'];
  const validSidebarModes: SidebarMode[] = ['expanded', 'compact', 'collapsed'];
  const validNavLayouts: NavLayoutMode[] = ['sidebar', 'topbar'];
  const validDashModes: DashboardLayoutMode[] = ['complete', 'minimal'];
  const validChartStyles: ChartVisualStyle[] = ['classic', 'minimal', 'soft', 'colorful'];
  const validChartPalettes: ChartPaletteId[] = ['financial', 'theme', 'vibrant', 'monochrome'];
  const validBarRadii: ChartBarRadiusStyle[] = ['sharp', 'soft', 'rounded'];
  const validTableDensities: TableDensity[] = ['compact', 'standard', 'comfortable'];

  const rawOrder = Array.isArray(raw.dashboard?.widgetOrder)
    ? raw.dashboard.widgetOrder.filter((id): id is DashboardWidgetId =>
        DEFAULT_DASHBOARD_WIDGET_ORDER.includes(id as DashboardWidgetId)
      )
    : [];
  const dedupedOrder: DashboardWidgetId[] = Array.from(new Set(rawOrder));
  for (const id of DEFAULT_DASHBOARD_WIDGET_ORDER) {
    if (!dedupedOrder.includes(id)) dedupedOrder.push(id);
  }

  const rawHidden = Array.isArray(raw.dashboard?.hiddenWidgets)
    ? Array.from(
        new Set(
          raw.dashboard.hiddenWidgets.filter((id): id is DashboardWidgetId =>
            DEFAULT_DASHBOARD_WIDGET_ORDER.includes(id as DashboardWidgetId)
          )
        )
      )
    : [];

  const shadowIntensity =
    typeof raw.shadowIntensity === 'number' && Number.isFinite(raw.shadowIntensity)
      ? Math.max(0, Math.min(100, Math.round(raw.shadowIntensity)))
      : DEFAULT_STUDIO_APPEARANCE.shadowIntensity;

  const lineWidth =
    typeof raw.charts?.lineWidth === 'number' && Number.isFinite(raw.charts.lineWidth)
      ? Math.max(1.5, Math.min(4, Number(raw.charts.lineWidth)))
      : DEFAULT_STUDIO_APPEARANCE.charts.lineWidth;

  return {
    appearanceMode: validModes.includes(raw.appearanceMode as AppearanceModePreference)
      ? (raw.appearanceMode as AppearanceModePreference)
      : DEFAULT_STUDIO_APPEARANCE.appearanceMode,
    themeId: validThemes.includes(raw.themeId as StudioThemeId)
      ? (raw.themeId as StudioThemeId)
      : DEFAULT_STUDIO_APPEARANCE.themeId,
    accentColor:
      typeof raw.accentColor === 'string' && isValidHexColor(raw.accentColor)
        ? raw.accentColor.toUpperCase()
        : DEFAULT_STUDIO_APPEARANCE.accentColor,
    useCustomAccent: Boolean(raw.useCustomAccent),
    cardStyle: validCardStyles.includes(raw.cardStyle as CardVisualStyle)
      ? (raw.cardStyle as CardVisualStyle)
      : DEFAULT_STUDIO_APPEARANCE.cardStyle,
    shadowIntensity,
    borderVisibility: validBorders.includes(raw.borderVisibility as BorderVisibility)
      ? (raw.borderVisibility as BorderVisibility)
      : DEFAULT_STUDIO_APPEARANCE.borderVisibility,
    surfaceTint: validTints.includes(raw.surfaceTint as SurfaceTint)
      ? (raw.surfaceTint as SurfaceTint)
      : DEFAULT_STUDIO_APPEARANCE.surfaceTint,
    radiusStyle: validRadii.includes(raw.radiusStyle as StudioRadiusStyle)
      ? (raw.radiusStyle as StudioRadiusStyle)
      : DEFAULT_STUDIO_APPEARANCE.radiusStyle,
    fontPairing: validFonts.includes(raw.fontPairing as FontPairingId)
      ? (raw.fontPairing as FontPairingId)
      : DEFAULT_STUDIO_APPEARANCE.fontPairing,
    fontSizeScale: validFontSizes.includes(raw.fontSizeScale as FontSizeScale)
      ? (raw.fontSizeScale as FontSizeScale)
      : DEFAULT_STUDIO_APPEARANCE.fontSizeScale,
    density: validDensities.includes(raw.density as DensityStyle)
      ? (raw.density as DensityStyle)
      : DEFAULT_STUDIO_APPEARANCE.density,
    navigation: {
      sidebarMode: validSidebarModes.includes(raw.navigation?.sidebarMode as SidebarMode)
        ? (raw.navigation?.sidebarMode as SidebarMode)
        : DEFAULT_STUDIO_APPEARANCE.navigation.sidebarMode,
      showCollapsedLabels: Boolean(raw.navigation?.showCollapsedLabels),
      layoutMode: validNavLayouts.includes(raw.navigation?.layoutMode as NavLayoutMode)
        ? (raw.navigation?.layoutMode as NavLayoutMode)
        : DEFAULT_STUDIO_APPEARANCE.navigation.layoutMode,
    },
    dashboard: {
      layoutMode: validDashModes.includes(raw.dashboard?.layoutMode as DashboardLayoutMode)
        ? (raw.dashboard?.layoutMode as DashboardLayoutMode)
        : DEFAULT_STUDIO_APPEARANCE.dashboard.layoutMode,
      widgetOrder: dedupedOrder,
      hiddenWidgets: rawHidden,
    },
    charts: {
      style: validChartStyles.includes(raw.charts?.style as ChartVisualStyle)
        ? (raw.charts?.style as ChartVisualStyle)
        : DEFAULT_STUDIO_APPEARANCE.charts.style,
      palette: validChartPalettes.includes(raw.charts?.palette as ChartPaletteId)
        ? (raw.charts?.palette as ChartPaletteId)
        : DEFAULT_STUDIO_APPEARANCE.charts.palette,
      lineWidth,
      barRadius: validBarRadii.includes(raw.charts?.barRadius as ChartBarRadiusStyle)
        ? (raw.charts?.barRadius as ChartBarRadiusStyle)
        : DEFAULT_STUDIO_APPEARANCE.charts.barRadius,
      showLegend:
        typeof raw.charts?.showLegend === 'boolean'
          ? raw.charts.showLegend
          : DEFAULT_STUDIO_APPEARANCE.charts.showLegend,
      showGrid:
        typeof raw.charts?.showGrid === 'boolean'
          ? raw.charts.showGrid
          : DEFAULT_STUDIO_APPEARANCE.charts.showGrid,
    },
    tables: {
      density: validTableDensities.includes(raw.tables?.density as TableDensity)
        ? (raw.tables?.density as TableDensity)
        : DEFAULT_STUDIO_APPEARANCE.tables.density,
      showDividers:
        typeof raw.tables?.showDividers === 'boolean'
          ? raw.tables.showDividers
          : DEFAULT_STUDIO_APPEARANCE.tables.showDividers,
      hoverHighlight:
        typeof raw.tables?.hoverHighlight === 'boolean'
          ? raw.tables.hoverHighlight
          : DEFAULT_STUDIO_APPEARANCE.tables.hoverHighlight,
      zebraStriping:
        typeof raw.tables?.zebraStriping === 'boolean'
          ? raw.tables.zebraStriping
          : DEFAULT_STUDIO_APPEARANCE.tables.zebraStriping,
    },
    accessibility: {
      highContrast: Boolean(raw.accessibility?.highContrast),
      enlargedText: Boolean(raw.accessibility?.enlargedText),
      reduceMotion: Boolean(raw.accessibility?.reduceMotion),
      strongFocus: Boolean(raw.accessibility?.strongFocus),
    },
  };
}

export function applyStudioAppearanceToDocument(
  studio: StudioAppearancePreferences,
  osPrefersDark = false
): ResolvedDesignTokens {
  const tokens = resolveDesignTokens(studio, osPrefersDark);
  if (typeof document === 'undefined') return tokens;

  const root = document.documentElement;
  const font = FONT_PAIRINGS.find((f) => f.id === studio.fontPairing) ?? FONT_PAIRINGS[0];
  const radius =
    STUDIO_RADIUS_OPTIONS.find((r) => r.id === studio.radiusStyle) ??
    STUDIO_RADIUS_OPTIONS[2];
  const density =
    DENSITY_OPTIONS.find((d) => d.id === studio.density) ?? DENSITY_OPTIONS[1];

  const basePxMap: Record<FontSizeScale, number> = {
    sm: 14.5,
    base: 16,
    lg: 17.25,
    xl: 18.5,
  };
  const effectiveFontPx =
    basePxMap[studio.fontSizeScale] + (studio.accessibility.enlargedText ? 1.5 : 0);

  // Card shadow computation based on cardStyle + shadowIntensity slider (0..100)
  const intensity = studio.shadowIntensity / 100;
  let cardShadow = 'none';
  if (studio.cardStyle === 'classic') {
    const a = (0.04 * intensity).toFixed(3);
    cardShadow =
      intensity > 0
        ? `0 1px 3px rgba(2, 6, 23, ${a}), 0 1px 2px rgba(2, 6, 23, ${(0.03 * intensity).toFixed(3)})`
        : 'none';
  } else if (studio.cardStyle === 'soft') {
    const a = (0.08 * intensity).toFixed(3);
    cardShadow =
      intensity > 0 ? `0 8px 24px -6px rgba(2, 6, 23, ${a})` : 'none';
  } else if (studio.cardStyle === 'elevated') {
    const a = (0.14 * intensity).toFixed(3);
    cardShadow =
      intensity > 0
        ? `0 14px 32px -8px rgba(2, 6, 23, ${a}), 0 4px 10px -2px rgba(2, 6, 23, ${(0.06 * intensity).toFixed(3)})`
        : 'none';
  }

  if (tokens.effectiveMode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // Design system CSS variables
  root.style.setProperty('--gf-background', tokens.background);
  root.style.setProperty('--gf-foreground', tokens.foreground);
  root.style.setProperty('--gf-surface', tokens.surface);
  root.style.setProperty('--gf-surface-secondary', tokens.surfaceSecondary);
  root.style.setProperty('--gf-primary', tokens.primary);
  root.style.setProperty('--gf-primary-hover', tokens.primaryHover);
  root.style.setProperty('--gf-primary-foreground', tokens.primaryForeground);
  root.style.setProperty('--gf-primary-soft', tokens.primarySoft);
  root.style.setProperty('--gf-primary-soft-strong', tokens.primarySoftStrong);
  root.style.setProperty('--gf-secondary', tokens.secondary);
  root.style.setProperty('--gf-muted', tokens.muted);
  root.style.setProperty('--gf-muted-foreground', tokens.mutedForeground);
  root.style.setProperty('--gf-border', tokens.border);
  root.style.setProperty('--gf-input', tokens.input);
  root.style.setProperty('--gf-focus', tokens.focus);
  root.style.setProperty('--gf-success', tokens.success);
  root.style.setProperty('--gf-success-soft', tokens.successSoft);
  root.style.setProperty('--gf-danger', tokens.danger);
  root.style.setProperty('--gf-danger-soft', tokens.dangerSoft);
  root.style.setProperty('--gf-warning', tokens.warning);
  root.style.setProperty('--gf-warning-soft', tokens.warningSoft);

  tokens.charts.forEach((c, idx) => {
    root.style.setProperty(`--gf-chart-${idx + 1}`, c);
  });

  // Compatibility aliases with legacy classes
  root.style.setProperty('--gf-accent', tokens.primary);
  root.style.setProperty('--gf-accent-hover', tokens.primaryHover);
  root.style.setProperty('--gf-accent-soft', tokens.primarySoft);
  root.style.setProperty('--gf-accent-soft-dark', tokens.primarySoftStrong);
  root.style.setProperty('--gf-canvas-bg', tokens.background);

  // Typography & Scale
  root.style.setProperty('--gf-font-sans', font.sansStack);
  root.style.setProperty('--gf-font-heading', font.headingStack);
  root.style.setProperty('--gf-font-mono', font.monoStack);
  root.style.setProperty('--gf-root-font-size', `${effectiveFontPx}px`);

  // Spacing, Radii, Shadows & Motion
  root.style.setProperty('--gf-radius-card', radius.cardPx);
  root.style.setProperty('--gf-radius-control', radius.controlPx);
  root.style.setProperty('--gf-radius-pill', radius.pillPx);
  root.style.setProperty('--gf-main-pad', density.mainPad);
  root.style.setProperty('--gf-card-pad', density.cardPad);
  root.style.setProperty('--gf-space-gap', density.gap);
  root.style.setProperty('--gf-shadow-card', cardShadow);
  root.style.setProperty(
    '--gf-transition-fast',
    studio.accessibility.reduceMotion
      ? '0.01ms'
      : '160ms cubic-bezier(0.22, 1, 0.36, 1)'
  );

  root.dataset.themeId = studio.themeId;
  root.dataset.cardStyle = studio.cardStyle;
  root.dataset.density = studio.density;
  root.dataset.radius = studio.radiusStyle;
  root.dataset.fontSize = studio.fontSizeScale;
  root.dataset.tableDensity = studio.tables.density;
  root.dataset.tableDividers = String(studio.tables.showDividers);
  root.dataset.tableHover = String(studio.tables.hoverHighlight);
  root.dataset.tableZebra = String(studio.tables.zebraStriping);
  root.dataset.highContrast = String(studio.accessibility.highContrast);
  root.dataset.reduceMotion = String(studio.accessibility.reduceMotion);
  root.dataset.strongFocus = String(studio.accessibility.strongFocus);

  return tokens;
}

export function mapStudioToFirestoreCore(
  studio: StudioAppearancePreferences,
  effectiveThemeMode: ThemeMode
): { appearance: AppearanceSettings; theme: ThemeMode } {
  const presetMap: Record<StudioThemeId, ThemePresetId> = {
    classic: 'classic_blue',
    emerald: 'emerald_exec',
    ocean: 'ocean_deep',
    paper: 'amber_warm',
    graphite: 'slate_editorial',
    violet: 'plum_studio',
    midnight: 'custom',
    high_contrast: 'custom',
  };

  const radiusMap: Record<StudioRadiusStyle, RadiusStyle> = {
    square: 'sharp',
    soft: 'rounded',
    rounded: 'rounded',
    extra_rounded: 'soft',
  };

  const surfaceMap: Record<SurfaceTint, SurfaceStyle> = {
    theme: 'default',
    neutral: 'default',
    warm: 'warm',
    slate: 'slate',
    pure: 'crisp',
  };

  const tokens = resolveDesignTokens(studio, effectiveThemeMode === 'dark');

  return {
    theme: effectiveThemeMode,
    appearance: {
      presetId: studio.useCustomAccent ? 'custom' : presetMap[studio.themeId],
      accentColor: tokens.primary,
      fontPairing: studio.fontPairing,
      surfaceStyle: surfaceMap[studio.surfaceTint],
      radiusStyle: radiusMap[studio.radiusStyle],
      density: studio.density,
    },
  };
}

export function hydrateStudioFromFirestoreCore(
  core?: Partial<AppearanceSettings> | null,
  coreTheme?: ThemeMode
): StudioAppearancePreferences {
  const safe = sanitizeAppearance(core);
  const reversePreset: Record<ThemePresetId, StudioThemeId> = {
    classic_blue: 'classic',
    emerald_exec: 'emerald',
    ocean_deep: 'ocean',
    amber_warm: 'paper',
    slate_editorial: 'graphite',
    plum_studio: 'violet',
    custom: coreTheme === 'dark' ? 'midnight' : 'classic',
  };
  const reverseRadius: Record<RadiusStyle, StudioRadiusStyle> = {
    sharp: 'square',
    rounded: 'rounded',
    soft: 'extra_rounded',
  };
  const reverseSurface: Record<SurfaceStyle, SurfaceTint> = {
    default: 'theme',
    warm: 'warm',
    slate: 'slate',
    crisp: 'pure',
  };

  return sanitizeStudioAppearance({
    ...DEFAULT_STUDIO_APPEARANCE,
    appearanceMode: coreTheme === 'dark' ? 'dark' : 'light',
    themeId: reversePreset[safe.presetId],
    accentColor: safe.accentColor,
    useCustomAccent: safe.presetId === 'custom',
    fontPairing: safe.fontPairing,
    surfaceTint: reverseSurface[safe.surfaceStyle],
    radiusStyle: reverseRadius[safe.radiusStyle],
    density: safe.density,
  });
}

export function readStoredStudioAppearance(uid?: string | null): StudioAppearancePreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      (uid ? window.localStorage.getItem(getStudioStorageKey(uid)) : null) ??
      window.localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeStudioAppearance(JSON.parse(raw) as Partial<StudioAppearancePreferences>);
  } catch {
    return null;
  }
}

export function writeStoredStudioAppearance(
  studio: StudioAppearancePreferences,
  uid?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify(studio);
    window.localStorage.setItem(STUDIO_STORAGE_KEY, payload);
    if (uid) {
      window.localStorage.setItem(getStudioStorageKey(uid), payload);
    }
  } catch {
    // Ignore quota errors
  }
}

/* Legacy helpers kept intact for backward compatibility */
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
  const studio = hydrateStudioFromFirestoreCore(appearance, themeMode);
  applyStudioAppearanceToDocument(studio, themeMode === 'dark');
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
