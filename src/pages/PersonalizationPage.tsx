import React, { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  ArrowDown,
  ArrowUp,
  BarChart2,
  Check,
  Eye,
  GripVertical,
  Layout,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Table2,
  TrendingDown,
  TrendingUp,
  Type,
  X,
} from 'lucide-react';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  ACCENT_SWATCHES,
  applyThemeSelection,
  DASHBOARD_WIDGET_META,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  DENSITY_OPTIONS,
  FONT_PAIRINGS,
  FONT_SIZE_OPTIONS,
  normalizeHexInput,
  resolveEffectiveThemeMode,
  STUDIO_RADIUS_OPTIONS,
  STUDIO_THEMES,
} from '../lib/appearance';
import type {
  AppearanceModePreference,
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
  SidebarMode,
  StudioAppearancePreferences,
  StudioRadiusStyle,
  StudioThemeId,
  SurfaceTint,
  TableDensity,
} from '../types/finance';

type StudioTab =
  | 'all'
  | 'theme'
  | 'surface'
  | 'navigation'
  | 'charts'
  | 'accessibility';

const CARD_STYLE_OPTIONS: Array<{
  id: CardVisualStyle;
  label: string;
  description: string;
}> = [
  { id: 'classic', label: 'Clássico', description: 'Borda definida e elevação sutil.' },
  { id: 'soft', label: 'Soft', description: 'Superfície leve e sombra difusa.' },
  { id: 'flat', label: 'Flat', description: 'Minimalista sem sombra.' },
  { id: 'elevated', label: 'Elevado', description: 'Maior profundidade entre planos.' },
];

const BORDER_VISIBILITY_OPTIONS: Array<{ id: BorderVisibility; label: string }> = [
  { id: 'hidden', label: 'Oculta' },
  { id: 'subtle', label: 'Sutil' },
  { id: 'standard', label: 'Padrão' },
  { id: 'strong', label: 'Forte' },
];

const SURFACE_TINT_OPTIONS: Array<{
  id: SurfaceTint;
  label: string;
  lightSwatch: string;
  darkSwatch: string;
}> = [
  { id: 'theme', label: 'Do Tema', lightSwatch: '#F1F5FB', darkSwatch: '#0E172A' },
  { id: 'neutral', label: 'Neutro', lightSwatch: '#F5F7FA', darkSwatch: '#0F172A' },
  { id: 'warm', label: 'Quente', lightSwatch: '#FAF7F2', darkSwatch: '#1D1915' },
  { id: 'slate', label: 'Ardósia', lightSwatch: '#EEF2F6', darkSwatch: '#111827' },
  { id: 'pure', label: 'Puro', lightSwatch: '#FFFFFF', darkSwatch: '#0B0F1A' },
];

const CHART_STYLE_OPTIONS: Array<{ id: ChartVisualStyle; label: string }> = [
  { id: 'classic', label: 'Clássico' },
  { id: 'minimal', label: 'Minimalista' },
  { id: 'soft', label: 'Suave' },
  { id: 'colorful', label: 'Colorido' },
];

const CHART_PALETTE_OPTIONS: Array<{ id: ChartPaletteId; label: string }> = [
  { id: 'financial', label: 'Financeiro' },
  { id: 'theme', label: 'Tema Principal' },
  { id: 'vibrant', label: 'Vibrante' },
  { id: 'monochrome', label: 'Monocromático' },
];

const CHART_RADIUS_OPTIONS: Array<{ id: ChartBarRadiusStyle; label: string }> = [
  { id: 'sharp', label: 'Reto' },
  { id: 'soft', label: 'Suave' },
  { id: 'rounded', label: 'Arredondado' },
];

const TABLE_DENSITY_OPTIONS: Array<{ id: TableDensity; label: string }> = [
  { id: 'compact', label: 'Compacta' },
  { id: 'standard', label: 'Padrão' },
  { id: 'comfortable', label: 'Confortável' },
];

export function PersonalizationPage() {
  const {
    studioPrefs,
    savedStudioPrefs,
    hasUnsavedStudioChanges,
    osPrefersDark,
    designTokens,
    setPreviewStudioPrefs,
    commitStudioPrefs,
    discardStudioPreview,
    resetStudioPrefs,
  } = useFinanceData();

  const [activeTab, setActiveTab] = useState<StudioTab>('all');
  const [hexInput, setHexInput] = useState(studioPrefs.accentColor);
  const [hexError, setHexError] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [draggingWidget, setDraggingWidget] = useState<DashboardWidgetId | null>(null);

  useEffect(() => {
    setHexInput(studioPrefs.accentColor);
    setHexError(false);
  }, [studioPrefs.accentColor]);

  const showSection = (tab: Exclude<StudioTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  const updateDraft = (
    updater:
      | Partial<StudioAppearancePreferences>
      | ((prev: StudioAppearancePreferences) => StudioAppearancePreferences)
  ) => {
    setStatusNotice(null);
    const next =
      typeof updater === 'function'
        ? updater(studioPrefs)
        : { ...studioPrefs, ...updater };
    setPreviewStudioPrefs(next);
  };

  const handleApply = () => {
    commitStudioPrefs(studioPrefs);
    setStatusNotice('Preferências aplicadas e salvas com sucesso.');
    window.setTimeout(() => setStatusNotice(null), 2600);
  };

  const handleCancel = () => {
    discardStudioPreview();
    setStatusNotice('Alterações não salvas descartadas.');
    window.setTimeout(() => setStatusNotice(null), 2200);
  };

  const handleReset = () => {
    resetStudioPrefs();
    setStatusNotice('Aparência padrão restaurada. Seus dados financeiros não foram alterados.');
    window.setTimeout(() => setStatusNotice(null), 3200);
  };

  const handleHexChange = (raw: string) => {
    setHexInput(raw);
    const normalized = normalizeHexInput(raw);
    if (normalized) {
      setHexError(false);
      updateDraft({ accentColor: normalized, useCustomAccent: true });
    } else {
      setHexError(raw.trim().length > 0);
    }
  };

  const moveWidget = (widgetId: DashboardWidgetId, direction: -1 | 1) => {
    updateDraft((prev) => {
      const order = [...prev.dashboard.widgetOrder];
      const idx = order.indexOf(widgetId);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= order.length) return prev;
      [order[idx], order[target]] = [order[target], order[idx]];
      return {
        ...prev,
        dashboard: { ...prev.dashboard, widgetOrder: order },
      };
    });
  };

  const reorderWidgets = (fromId: DashboardWidgetId, toId: DashboardWidgetId) => {
    if (fromId === toId) return;
    updateDraft((prev) => {
      const order = [...prev.dashboard.widgetOrder];
      const fromIdx = order.indexOf(fromId);
      const toIdx = order.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [item] = order.splice(fromIdx, 1);
      order.splice(toIdx, 0, item);
      return {
        ...prev,
        dashboard: { ...prev.dashboard, widgetOrder: order },
      };
    });
  };

  const toggleWidgetVisibility = (widgetId: DashboardWidgetId) => {
    updateDraft((prev) => {
      const hidden = prev.dashboard.hiddenWidgets.includes(widgetId)
        ? prev.dashboard.hiddenWidgets.filter((id) => id !== widgetId)
        : [...prev.dashboard.hiddenWidgets, widgetId];
      return {
        ...prev,
        dashboard: { ...prev.dashboard, hiddenWidgets: hidden },
      };
    });
  };

  const activeFont = useMemo(
    () => FONT_PAIRINGS.find((f) => f.id === studioPrefs.fontPairing) ?? FONT_PAIRINGS[0],
    [studioPrefs.fontPairing]
  );

  const effectiveMode = resolveEffectiveThemeMode(studioPrefs.appearanceMode, osPrefersDark);

  const previewChartBars = [
    { label: 'Jul', inc: 62, exp: 40 },
    { label: 'Ago', inc: 74, exp: 48 },
    { label: 'Set', inc: 68, exp: 52 },
    { label: 'Out', inc: 86, exp: 44 },
  ];

  const tabs: Array<{ id: StudioTab; label: string }> = [
    { id: 'all', label: 'Tudo' },
    { id: 'theme', label: 'Tema e Cores' },
    { id: 'surface', label: 'Superfícies e Texto' },
    { id: 'navigation', label: 'Navegação e Dashboard' },
    { id: 'charts', label: 'Gráficos e Tabelas' },
    { id: 'accessibility', label: 'Acessibilidade' },
  ];

  return (
    <div className="gf-stack-gap gf-page-enter">
      {/* Top Studio Control Bar */}
      <div className="gf-card gf-card-pad flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-lg gf-btn-primary flex items-center justify-center shrink-0">
            <Palette className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold gf-text">
                Personalizar aparência
              </h2>
              {hasUnsavedStudioChanges && (
                <span className="text-xs font-medium gf-text-warning">
                  · Alterações em pré-visualização
                </span>
              )}
              {statusNotice && !hasUnsavedStudioChanges && (
                <span className="text-xs font-medium gf-text-success">
                  · {statusNotice}
                </span>
              )}
            </div>
            <p className="text-xs gf-text-muted mt-0.5 leading-relaxed">
              Ajuste o visual em tempo real sem alterar seus dados financeiros. Clique em Aplicar alterações para salvar definitivamente na conta.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="gf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar aparência padrão
          </button>

          {hasUnsavedStudioChanges && (
            <button
              type="button"
              onClick={handleCancel}
              className="gf-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Cancelar
            </button>
          )}

          <button
            type="button"
            onClick={handleApply}
            disabled={!hasUnsavedStudioChanges && JSON.stringify(studioPrefs) === JSON.stringify(savedStudioPrefs)}
            className="gf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Aplicar alterações
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="gf-segmented p-1 flex flex-wrap gap-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'gf-segmented-active'
                  : 'gf-text-muted hover:gf-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Split: Controls (Left 8 cols) + Sticky Live Preview (Right 4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gf-grid-gap items-start">
        <div className="xl:col-span-8 gf-stack-gap">
          {/* 5.1 Aparência Geral */}
          {showSection('theme') && (
            <section className="gf-card gf-card-pad space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold gf-text">
                    Modo de aparência
                  </h3>
                  <p className="text-xs gf-text-muted mt-0.5">
                    Escolha Claro, Escuro ou Automático para acompanhar o sistema operacional.
                  </p>
                </div>
                <span className="text-xs gf-text-muted whitespace-nowrap">
                  Ativo: {effectiveMode === 'dark' ? 'Escuro' : 'Claro'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: 'light',
                      label: 'Claro',
                      desc: 'Superfícies iluminadas e nítidas',
                      Icon: Sun,
                    },
                    {
                      id: 'dark',
                      label: 'Escuro',
                      desc: 'Menor brilho para uso prolongado',
                      Icon: Moon,
                    },
                    {
                      id: 'auto',
                      label: 'Automático',
                      desc: `Segue seu sistema (${osPrefersDark ? 'Escuro' : 'Claro'})`,
                      Icon: Monitor,
                    },
                  ] as Array<{
                    id: AppearanceModePreference;
                    label: string;
                    desc: string;
                    Icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map(({ id, label, desc, Icon }) => {
                  const active = studioPrefs.appearanceMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateDraft({ appearanceMode: id })}
                      className={`p-3.5 rounded-lg border text-left transition-colors flex items-start gap-3 ${
                        active
                          ? 'gf-accent-border gf-bg-primary-soft'
                          : 'gf-surface-secondary hover:gf-surface'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          active ? 'gf-text-primary' : 'gf-text-muted'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold gf-text">{label}</p>
                        <p className="text-[11px] gf-text-muted mt-0.5">{desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5.2 Temas Predefinidos */}
          {showSection('theme') && (
            <section className="gf-card gf-card-pad space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 gf-text-primary shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold gf-text">
                    Temas predefinidos
                  </h3>
                  <p className="text-xs gf-text-muted">
                    Cada tema traz paletas clara e escura equilibradas pelo design system.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {STUDIO_THEMES.map((themeDef) => {
                  const isSelected = studioPrefs.themeId === themeDef.id;
                  const previewMode =
                    studioPrefs.appearanceMode === 'auto'
                      ? osPrefersDark
                        ? 'dark'
                        : 'light'
                      : studioPrefs.appearanceMode;
                  const pal = previewMode === 'dark' ? themeDef.dark : themeDef.light;

                  return (
                    <button
                      key={themeDef.id}
                      type="button"
                      onClick={() =>
                        updateDraft((prev) =>
                          applyThemeSelection(prev, themeDef.id as StudioThemeId)
                        )
                      }
                      className={`p-3 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'gf-accent-border ring-2 ring-offset-1 ring-current gf-bg-primary-soft'
                          : 'gf-surface hover:gf-surface-secondary'
                      }`}
                    >
                      {/* Miniature real UI mockup using theme tokens */}
                      <div
                        className="h-20 rounded-lg p-2 border flex flex-col justify-between mb-2.5"
                        style={{
                          backgroundColor: pal.background,
                          borderColor: pal.border,
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: pal.primary }}
                            />
                            <span
                              className="text-[10px] font-semibold truncate"
                              style={{ color: pal.foreground }}
                            >
                              {themeDef.name}
                            </span>
                          </div>
                          {isSelected && (
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: pal.primary }}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>

                        <div
                          className="rounded-md p-1.5 border flex items-center justify-between gap-1"
                          style={{
                            backgroundColor: pal.surface,
                            borderColor: pal.border,
                          }}
                        >
                          <span
                            className="text-[10px] font-mono font-bold tabular-nums"
                            style={{ color: pal.foreground }}
                          >
                            R$ 4.850
                          </span>
                          <span
                            className="text-[9px] font-mono font-semibold"
                            style={{ color: pal.success }}
                          >
                            +12%
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold gf-text">
                          {themeDef.name}
                        </span>
                        <span className="text-[10px] gf-text-muted">
                          {themeDef.preferredMode === 'dark' ? 'Escuro' : 'Claro'}
                        </span>
                      </div>
                      <p className="text-[11px] gf-text-muted mt-0.5 leading-snug line-clamp-2">
                        {themeDef.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5.3 Cor principal */}
          {showSection('theme') && (
            <section className="gf-card gf-card-pad space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold gf-text">
                    Cor principal
                  </h3>
                  <p className="text-xs gf-text-muted mt-0.5">
                    Atualiza botões primários, links, seleções, foco e navegação. Receitas e despesas mantêm suas cores semânticas.
                  </p>
                </div>
                {studioPrefs.useCustomAccent && (
                  <button
                    type="button"
                    onClick={() => {
                      const def =
                        STUDIO_THEMES.find((t) => t.id === studioPrefs.themeId) ??
                        STUDIO_THEMES[6];
                      const pal = effectiveMode === 'dark' ? def.dark : def.light;
                      updateDraft({
                        useCustomAccent: false,
                        accentColor: pal.primary,
                      });
                    }}
                    className="text-xs font-medium gf-text-primary hover:underline"
                  >
                    Usar cor padrão do tema
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {ACCENT_SWATCHES.map((swatch) => {
                  const active =
                    studioPrefs.useCustomAccent &&
                    studioPrefs.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() =>
                        updateDraft({
                          accentColor: swatch.hex,
                          useCustomAccent: true,
                        })
                      }
                      className={`p-2 rounded-lg border flex items-center gap-2 text-left transition-colors ${
                        active
                          ? 'gf-accent-border gf-bg-primary-soft'
                          : 'gf-surface-secondary hover:gf-surface'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center text-white"
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </span>
                      <span className="text-xs font-medium gf-text truncate">
                        {swatch.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="gf-accent-picker"
                    className="text-xs font-medium gf-text-muted"
                  >
                    Seletor livre:
                  </label>
                  <input
                    id="gf-accent-picker"
                    type="color"
                    value={designTokens.primary}
                    onChange={(e) =>
                      updateDraft({
                        accentColor: e.target.value.toUpperCase(),
                        useCustomAccent: true,
                      })
                    }
                    className="w-9 h-9 rounded-lg border gf-border-base cursor-pointer bg-transparent p-0.5"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="gf-accent-hex"
                    className="text-xs font-medium gf-text-muted"
                  >
                    Código HEX:
                  </label>
                  <input
                    id="gf-accent-hex"
                    type="text"
                    maxLength={7}
                    value={hexInput}
                    onChange={(e) => handleHexChange(e.target.value)}
                    placeholder="#2563EB"
                    className="gf-input px-2.5 py-1.5 text-xs font-mono uppercase w-28"
                  />
                  {hexError && (
                    <span className="text-[11px] gf-text-danger">
                      Use formato #RRGGBB
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 5.4 Estilo dos cartões & 5.5 Arredondamento */}
          {showSection('surface') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gf-grid-gap">
              <section className="gf-card gf-card-pad space-y-4">
                <div>
                  <h3 className="text-sm font-semibold gf-text">
                    Estilo dos cartões
                  </h3>
                  <p className="text-xs gf-text-muted mt-0.5">
                    Controle elevação, visibilidade das bordas e tom das superfícies.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {CARD_STYLE_OPTIONS.map((opt) => {
                    const active = studioPrefs.cardStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateDraft({ cardStyle: opt.id })}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          active
                            ? 'gf-accent-border gf-bg-primary-soft'
                            : 'gf-surface-secondary hover:gf-surface'
                        }`}
                      >
                        <p className="text-xs font-semibold gf-text">{opt.label}</p>
                        <p className="text-[11px] gf-text-muted mt-0.5 leading-snug">
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium gf-text-muted">
                      Intensidade da sombra
                    </span>
                    <span className="font-mono tabular-nums gf-text">
                      {studioPrefs.shadowIntensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={studioPrefs.shadowIntensity}
                    onChange={(e) =>
                      updateDraft({ shadowIntensity: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--gf-primary)] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium gf-text-muted">
                    Visibilidade das bordas
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {BORDER_VISIBILITY_OPTIONS.map((opt) => {
                      const active = studioPrefs.borderVisibility === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDraft({ borderVisibility: opt.id })}
                          className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium gf-text-muted">
                    Cor das superfícies
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {SURFACE_TINT_OPTIONS.map((opt) => {
                      const active = studioPrefs.surfaceTint === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDraft({ surfaceTint: opt.id })}
                          className={`p-2 rounded-lg border text-center transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft'
                              : 'gf-surface-secondary'
                          }`}
                        >
                          <span
                            className="block w-5 h-5 rounded mx-auto border gf-border-base mb-1"
                            style={{
                              backgroundColor:
                                effectiveMode === 'dark'
                                  ? opt.darkSwatch
                                  : opt.lightSwatch,
                            }}
                          />
                          <span className="text-[11px] font-medium gf-text block truncate">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 5.5 Arredondamento & 5.7 Espaçamento */}
              <section className="gf-card gf-card-pad space-y-5">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Layout className="w-4 h-4 gf-text-primary shrink-0" />
                    <h3 className="text-sm font-semibold gf-text">
                      Arredondamento
                    </h3>
                  </div>
                  <p className="text-xs gf-text-muted">
                    Aplicado globalmente a cartões, botões, campos, menus e modais.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {STUDIO_RADIUS_OPTIONS.map((rad) => {
                      const active = studioPrefs.radiusStyle === rad.id;
                      return (
                        <button
                          key={rad.id}
                          type="button"
                          onClick={() =>
                            updateDraft({ radiusStyle: rad.id as StudioRadiusStyle })
                          }
                          className={`p-2.5 border text-left flex items-center justify-between transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft'
                              : 'gf-surface-secondary hover:gf-surface'
                          }`}
                          style={{ borderRadius: rad.controlPx }}
                        >
                          <span className="text-xs font-semibold gf-text">
                            {rad.label}
                          </span>
                          <span
                            className="w-5 h-5 border-2 border-current gf-text-muted"
                            style={{ borderRadius: rad.controlPx }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5.7 Espaçamento */}
                <div className="space-y-2.5 pt-2 border-t gf-border-base">
                  <h3 className="text-sm font-semibold gf-text">
                    Espaçamento
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {DENSITY_OPTIONS.map((den) => {
                      const active = studioPrefs.density === den.id;
                      return (
                        <button
                          key={den.id}
                          type="button"
                          onClick={() =>
                            updateDraft({ density: den.id as DensityStyle })
                          }
                          className={`p-3 rounded-lg border text-left transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft'
                              : 'gf-surface-secondary hover:gf-surface'
                          }`}
                        >
                          <p className="text-xs font-semibold gf-text">{den.label}</p>
                          <p className="text-[11px] gf-text-muted mt-0.5 leading-snug">
                            {den.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* 5.6 Texto e leitura */}
          {showSection('surface') && (
            <section className="gf-card gf-card-pad space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 gf-text-primary shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold gf-text">
                      Texto e leitura
                    </h3>
                    <p className="text-xs gf-text-muted">
                      Fonte principal e escala de tamanho para textos, títulos e números.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {FONT_SIZE_OPTIONS.map((sz) => {
                    const active = studioPrefs.fontSizeScale === sz.id;
                    return (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() =>
                          updateDraft({ fontSizeScale: sz.id as FontSizeScale })
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          active
                            ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                            : 'gf-surface-secondary gf-text-muted'
                        }`}
                      >
                        {sz.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {FONT_PAIRINGS.map((fp) => {
                  const active = studioPrefs.fontPairing === fp.id;
                  return (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() =>
                        updateDraft({ fontPairing: fp.id as FontPairingId })
                      }
                      className={`p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
                        active
                          ? 'gf-accent-border gf-bg-primary-soft'
                          : 'gf-surface-secondary hover:gf-surface'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold gf-text">
                          {fp.name}
                        </span>
                        {active && (
                          <Check className="w-4 h-4 gf-text-primary shrink-0" />
                        )}
                      </div>
                      <p
                        className="text-base font-bold gf-text"
                        style={{ fontFamily: fp.headingStack }}
                      >
                        Resumo Financeiro
                      </p>
                      <p
                        className="text-sm font-semibold tabular-nums gf-text-success"
                        style={{ fontFamily: fp.monoStack }}
                      >
                        R$ 4.250,00
                      </p>
                      <p className="text-[11px] gf-text-muted leading-snug">
                        {fp.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5.8 Navegação & 5.9 Meu dashboard */}
          {showSection('navigation') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gf-grid-gap">
              <section className="gf-card gf-card-pad space-y-4">
                <div className="flex items-center gap-2">
                  <PanelLeft className="w-4 h-4 gf-text-primary shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold gf-text">
                      Navegação
                    </h3>
                    <p className="text-xs gf-text-muted">
                      Ajuste a largura do menu lateral ou use barra superior compacta.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium gf-text-muted">
                    Modo da barra lateral
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'expanded', label: 'Expandida' },
                        { id: 'compact', label: 'Compacta' },
                        { id: 'collapsed', label: 'Recolhida' },
                      ] as Array<{ id: SidebarMode; label: string }>
                    ).map((opt) => {
                      const active = studioPrefs.navigation.sidebarMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              navigation: {
                                ...prev.navigation,
                                sidebarMode: opt.id,
                              },
                            }))
                          }
                          className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-lg border gf-surface-secondary cursor-pointer">
                  <span className="text-xs font-medium gf-text">
                    Mostrar rótulos dos ícones quando recolhida
                  </span>
                  <input
                    type="checkbox"
                    checked={studioPrefs.navigation.showCollapsedLabels}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        navigation: {
                          ...prev.navigation,
                          showCollapsedLabels: e.target.checked,
                        },
                      }))
                    }
                    className="w-4 h-4 accent-[var(--gf-primary)]"
                  />
                </label>

                <div className="space-y-2">
                  <p className="text-xs font-medium gf-text-muted">
                    Layout da navegação no desktop
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'sidebar', label: 'Barra lateral' },
                        { id: 'topbar', label: 'Barra superior compacta' },
                      ] as Array<{ id: NavLayoutMode; label: string }>
                    ).map((opt) => {
                      const active = studioPrefs.navigation.layoutMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              navigation: {
                                ...prev.navigation,
                                layoutMode: opt.id,
                              },
                            }))
                          }
                          className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 5.9 Meu dashboard */}
              <section className="gf-card gf-card-pad space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 gf-text-primary shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold gf-text">
                        Meu dashboard
                      </h3>
                      <p className="text-xs gf-text-muted">
                        Arraste ou use as setas para reordenar e ocultar blocos.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        dashboard: {
                          layoutMode: 'complete',
                          widgetOrder: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
                          hiddenWidgets: [],
                        },
                      }))
                    }
                    className="text-xs font-medium gf-text-primary hover:underline whitespace-nowrap"
                  >
                    Restaurar layout
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'complete', label: 'Modo Completo' },
                      { id: 'minimal', label: 'Modo Minimalista' },
                    ] as Array<{ id: DashboardLayoutMode; label: string }>
                  ).map((opt) => {
                    const active = studioPrefs.dashboard.layoutMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            dashboard: { ...prev.dashboard, layoutMode: opt.id },
                          }))
                        }
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                          active
                            ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                            : 'gf-surface-secondary gf-text-muted'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  {studioPrefs.dashboard.widgetOrder.map((wid, index) => {
                    const meta = DASHBOARD_WIDGET_META[wid];
                    const visible = !studioPrefs.dashboard.hiddenWidgets.includes(wid);
                    return (
                      <div
                        key={wid}
                        draggable
                        onDragStart={() => setDraggingWidget(wid)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggingWidget) reorderWidgets(draggingWidget, wid);
                          setDraggingWidget(null);
                        }}
                        onDragEnd={() => setDraggingWidget(null)}
                        className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                          draggingWidget === wid
                            ? 'gf-accent-border gf-bg-primary-soft'
                            : 'gf-surface-secondary'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical className="w-4 h-4 gf-text-muted shrink-0 cursor-grab" />
                          <input
                            type="checkbox"
                            checked={visible}
                            onChange={() => toggleWidgetVisibility(wid)}
                            aria-label={`Mostrar ${meta.label}`}
                            className="w-4 h-4 accent-[var(--gf-primary)] shrink-0"
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-medium truncate ${
                                visible ? 'gf-text' : 'gf-text-muted line-through'
                              }`}
                            >
                              {meta.label}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveWidget(wid, -1)}
                            aria-label={`Mover ${meta.label} para cima`}
                            className="p-1 rounded gf-btn-secondary disabled:opacity-35"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              index === studioPrefs.dashboard.widgetOrder.length - 1
                            }
                            onClick={() => moveWidget(wid, 1)}
                            aria-label={`Mover ${meta.label} para baixo`}
                            className="p-1 rounded gf-btn-secondary disabled:opacity-35"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* 5.10 Visualização dos gráficos & 5.11 Tabelas */}
          {showSection('charts') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gf-grid-gap">
              <section className="gf-card gf-card-pad space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 gf-text-primary shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold gf-text">
                      Visualização dos gráficos
                    </h3>
                    <p className="text-xs gf-text-muted">
                      Ajuste paleta, estilo das barras, espessura das linhas e grade.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium gf-text-muted">Estilo</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {CHART_STYLE_OPTIONS.map((opt) => {
                      const active = studioPrefs.charts.style === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              charts: { ...prev.charts, style: opt.id },
                            }))
                          }
                          className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium gf-text-muted">
                    Paleta dos gráficos
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CHART_PALETTE_OPTIONS.map((opt) => {
                      const active = studioPrefs.charts.palette === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              charts: { ...prev.charts, palette: opt.id },
                            }))
                          }
                          className={`py-2 px-2.5 text-xs font-medium rounded-lg border text-left transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium gf-text-muted">
                      Espessura das linhas
                    </span>
                    <span className="font-mono tabular-nums gf-text">
                      {studioPrefs.charts.lineWidth}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={4}
                    step={0.5}
                    value={studioPrefs.charts.lineWidth}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        charts: {
                          ...prev.charts,
                          lineWidth: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-[var(--gf-primary)] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium gf-text-muted">
                    Arredondamento das barras
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CHART_RADIUS_OPTIONS.map((opt) => {
                      const active = studioPrefs.charts.barRadius === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              charts: { ...prev.charts, barRadius: opt.id },
                            }))
                          }
                          className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border gf-surface-secondary cursor-pointer">
                    <span className="text-xs font-medium gf-text">Legendas</span>
                    <input
                      type="checkbox"
                      checked={studioPrefs.charts.showLegend}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          charts: { ...prev.charts, showLegend: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-[var(--gf-primary)]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border gf-surface-secondary cursor-pointer">
                    <span className="text-xs font-medium gf-text">
                      Linhas de grade
                    </span>
                    <input
                      type="checkbox"
                      checked={studioPrefs.charts.showGrid}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          charts: { ...prev.charts, showGrid: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-[var(--gf-primary)]"
                    />
                  </label>
                </div>
              </section>

              {/* 5.11 Tabelas */}
              <section className="gf-card gf-card-pad space-y-4">
                <div className="flex items-center gap-2">
                  <Table2 className="w-4 h-4 gf-text-primary shrink-0" />
                  <div>
                    <h3 className="text-sm font-semibold gf-text">Tabelas</h3>
                    <p className="text-xs gf-text-muted">
                      Densidade das linhas, divisores, destaque ao passar o mouse e listras alternadas.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium gf-text-muted">
                    Densidade das linhas
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {TABLE_DENSITY_OPTIONS.map((opt) => {
                      const active = studioPrefs.tables.density === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              tables: { ...prev.tables, density: opt.id },
                            }))
                          }
                          className={`py-2 px-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                            active
                              ? 'gf-accent-border gf-bg-primary-soft gf-text-primary'
                              : 'gf-surface-secondary gf-text-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {(
                    [
                      {
                        key: 'showDividers',
                        label: 'Mostrar divisores entre linhas',
                      },
                      {
                        key: 'hoverHighlight',
                        label: 'Destacar linha ao passar o mouse',
                      },
                      {
                        key: 'zebraStriping',
                        label: 'Alternar cor das linhas (efeito zebra)',
                      },
                    ] as Array<{
                      key: 'showDividers' | 'hoverHighlight' | 'zebraStriping';
                      label: string;
                    }>
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg border gf-surface-secondary cursor-pointer"
                    >
                      <span className="text-xs font-medium gf-text">
                        {item.label}
                      </span>
                      <input
                        type="checkbox"
                        checked={studioPrefs.tables[item.key]}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            tables: {
                              ...prev.tables,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 accent-[var(--gf-primary)]"
                      />
                    </label>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* 5.12 Acessibilidade visual */}
          {showSection('accessibility') && (
            <section className="gf-card gf-card-pad space-y-4">
              <div className="flex items-center gap-2">
                <Accessibility className="w-4 h-4 gf-text-primary shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold gf-text">
                    Acessibilidade visual
                  </h3>
                  <p className="text-xs gf-text-muted">
                    Recursos de conforto visual, foco de teclado e redução de movimento.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      key: 'highContrast',
                      label: 'Alto contraste',
                      desc: 'Reforça contraste de textos, fundos e bordas.',
                    },
                    {
                      key: 'enlargedText',
                      label: 'Texto ampliado',
                      desc: 'Aumenta a escala global para facilitar a leitura.',
                    },
                    {
                      key: 'reduceMotion',
                      label: 'Reduzir animações',
                      desc: 'Desativa transições e movimentos na interface.',
                    },
                    {
                      key: 'strongFocus',
                      label: 'Indicadores de foco mais visíveis',
                      desc: 'Destaca elementos selecionados por teclado com anel nítido.',
                    },
                  ] as Array<{
                    key: keyof StudioAppearancePreferences['accessibility'];
                    label: string;
                    desc: string;
                  }>
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 p-3.5 rounded-lg border gf-surface-secondary cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-semibold gf-text">{item.label}</p>
                      <p className="text-[11px] gf-text-muted mt-0.5 leading-snug">
                        {item.desc}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={studioPrefs.accessibility[item.key]}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          accessibility: {
                            ...prev.accessibility,
                            [item.key]: e.target.checked,
                          },
                        }))
                      }
                      className="w-4 h-4 mt-0.5 accent-[var(--gf-primary)] shrink-0"
                    />
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Live Preview Column */}
        <aside className="xl:col-span-4 xl:sticky xl:top-20 space-y-4">
          <div className="gf-card gf-card-pad space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 gf-text-primary shrink-0" />
                <h3 className="text-sm font-semibold gf-text">
                  Pré-visualização em tempo real
                </h3>
              </div>
              <span className="text-[11px] gf-text-muted">
                {effectiveMode === 'dark' ? 'Escuro' : 'Claro'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl border gf-border-base gf-canvas space-y-3">
              {/* Mini header + primary button */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] gf-text-muted">Saldo do mês</p>
                  <p
                    className="text-lg font-bold tabular-nums gf-text truncate"
                    style={{ fontFamily: activeFont.monoStack }}
                  >
                    R$ 4.250,00
                  </p>
                </div>
                <button
                  type="button"
                  className="gf-btn-primary px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Ação principal
                </button>
              </div>

              {/* Mini KPI pair with explicit icon + text + color */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="gf-card p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] gf-text-muted">Receitas</span>
                    <TrendingUp className="w-3.5 h-3.5 gf-text-success" />
                  </div>
                  <p
                    className="text-sm font-bold tabular-nums gf-text-success mt-1"
                    style={{ fontFamily: activeFont.monoStack }}
                  >
                    +R$ 6.800,00
                  </p>
                </div>
                <div className="gf-card p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] gf-text-muted">Despesas</span>
                    <TrendingDown className="w-3.5 h-3.5 gf-text-danger" />
                  </div>
                  <p
                    className="text-sm font-bold tabular-nums gf-text-danger mt-1"
                    style={{ fontFamily: activeFont.monoStack }}
                  >
                    -R$ 2.550,00
                  </p>
                </div>
              </div>

              {/* Mini reactive Chart */}
              <div className="gf-card p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold gf-text">
                    Fluxo visual
                  </span>
                  {studioPrefs.charts.showLegend && (
                    <div className="flex items-center gap-2 text-[10px] gf-text-muted">
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-sm"
                          style={{ backgroundColor: designTokens.incomeColor }}
                        />
                        Entradas
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-sm"
                          style={{ backgroundColor: designTokens.expenseColor }}
                        />
                        Saídas
                      </span>
                    </div>
                  )}
                </div>

                <div
                  className="h-20 flex items-end justify-between gap-2 pt-2 relative"
                  style={{
                    borderBottom: `1px solid ${designTokens.gridColor}`,
                    backgroundImage: studioPrefs.charts.showGrid
                      ? `linear-gradient(to top, ${designTokens.gridColor} 1px, transparent 1px)`
                      : 'none',
                    backgroundSize: '100% 50%',
                  }}
                >
                  {previewChartBars.map((bar) => (
                    <div
                      key={bar.label}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                    >
                      <div className="w-full flex items-end justify-center gap-1 h-full">
                        <div
                          className="w-2.5 transition-all"
                          style={{
                            height: `${bar.inc}%`,
                            backgroundColor: designTokens.incomeColor,
                            borderTopLeftRadius: designTokens.barRadiusPx,
                            borderTopRightRadius: designTokens.barRadiusPx,
                            opacity: studioPrefs.charts.style === 'soft' ? 0.82 : 1,
                          }}
                        />
                        <div
                          className="w-2.5 transition-all"
                          style={{
                            height: `${bar.exp}%`,
                            backgroundColor: designTokens.expenseColor,
                            borderTopLeftRadius: designTokens.barRadiusPx,
                            borderTopRightRadius: designTokens.barRadiusPx,
                            opacity: studioPrefs.charts.style === 'soft' ? 0.82 : 1,
                          }}
                        />
                      </div>
                      <span className="text-[10px] gf-text-muted">{bar.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mini reactive Table */}
              <div className="gf-card overflow-hidden">
                <table className="gf-table text-[11px]">
                  <thead>
                    <tr>
                      <th className="px-2.5">Lançamento</th>
                      <th className="px-2.5 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-2.5 gf-text">Salário mensal</td>
                      <td className="px-2.5 text-right font-mono tabular-nums gf-text-success">
                        +R$ 6.800
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 gf-text">Supermercado</td>
                      <td className="px-2.5 text-right font-mono tabular-nums gf-text-danger">
                        -R$ 640
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 gf-text">Energia elétrica</td>
                      <td className="px-2.5 text-right font-mono tabular-nums gf-text-danger">
                        -R$ 215
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Mini Input + Focus Check */}
              <input
                type="text"
                readOnly
                value="Campo de formulário e foco"
                aria-label="Pré-visualização de campo de entrada"
                className="gf-input w-full px-3 py-1.5 text-xs"
              />
            </div>

            {/* Active token swatches */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium gf-text-muted">
                Tokens ativos do tema
              </p>
              <div className="flex items-center gap-1.5">
                {[
                  { title: 'Fundo', color: designTokens.background },
                  { title: 'Superfície', color: designTokens.surface },
                  { title: 'Principal', color: designTokens.primary },
                  { title: 'Receita', color: designTokens.success },
                  { title: 'Despesa', color: designTokens.danger },
                  { title: 'Alerta', color: designTokens.warning },
                ].map((tok) => (
                  <span
                    key={tok.title}
                    title={tok.title}
                    className="h-5 flex-1 rounded border gf-border-base"
                    style={{ backgroundColor: tok.color }}
                  />
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
