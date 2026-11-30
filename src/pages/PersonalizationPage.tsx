import { useState } from 'react';
import {
  Check,
  Layout,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Type,
} from 'lucide-react';
import { useFinanceData } from '../contexts/FinanceDataContext';
import {
  ACCENT_SWATCHES,
  DENSITY_OPTIONS,
  FONT_PAIRINGS,
  RADIUS_OPTIONS,
  SURFACE_OPTIONS,
  THEME_PRESETS,
} from '../lib/appearance';
import type {
  AppearanceSettings,
  DensityStyle,
  FontPairingId,
  RadiusStyle,
  SurfaceStyle,
} from '../types/finance';

export function PersonalizationPage() {
  const { theme, setThemeMode, appearance, updateAppearance, resetAppearance } = useFinanceData();
  const [savedFeedback, setSavedFeedback] = useState(false);

  const flashSaved = () => {
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    updateAppearance(preset.appearance, preset.theme);
    flashSaved();
  };

  const patchAppearance = (patch: Partial<AppearanceSettings>) => {
    updateAppearance({
      ...appearance,
      presetId: 'custom',
      ...patch,
    });
    flashSaved();
  };

  const handleReset = () => {
    resetAppearance();
    flashSaved();
  };

  const activeFont =
    FONT_PAIRINGS.find((f) => f.id === appearance.fontPairing) ?? FONT_PAIRINGS[0];

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg gf-accent-btn flex items-center justify-center shrink-0">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Aparência e Estilo do Sistema
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Escolha um tema pronto com 1 clique ou personalize cores, fontes, cantos e espaçamento. Tudo é salvo automaticamente na sua conta.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {savedFeedback && (
            <span className="text-xs font-medium text-[#16A34A] dark:text-emerald-400 whitespace-nowrap">
              Preferências salvas
            </span>
          )}
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar Padrão Clássico
          </button>
        </div>
      </div>

      {/* Section 1: 1-Click Pre-made Themes */}
      <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 gf-accent-text shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              1. Temas Prontos (1 clique)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combinações já equilibradas de cores, fundo e fonte.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {THEME_PRESETS.map((preset) => {
            const isSelected =
              appearance.presetId === preset.id && theme === preset.theme;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`p-3.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'gf-accent-border ring-2 ring-offset-1 ring-slate-300 dark:ring-slate-700 bg-slate-50/70 dark:bg-slate-800/60'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {/* Mini Visual UI Mockup */}
                <div
                  className="h-20 rounded-lg p-2.5 border border-black/10 flex flex-col justify-between mb-3"
                  style={{ backgroundColor: preset.previewBg }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded"
                        style={{ backgroundColor: preset.appearance.accentColor }}
                      />
                      <span
                        className="text-[10px] font-bold"
                        style={{ color: preset.previewText }}
                      >
                        Gestão Financeira
                      </span>
                    </div>
                    {isSelected && (
                      <span
                        className="w-4 h-4 rounded-full flex items-center justify-center text-white"
                        style={{ backgroundColor: preset.appearance.accentColor }}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div
                      className="flex-1 h-8 rounded p-1.5 border border-black/10 flex items-center justify-between"
                      style={{ backgroundColor: preset.previewCard }}
                    >
                      <span
                        className="text-[10px] font-mono font-bold"
                        style={{ color: preset.previewText }}
                      >
                        R$ 4.850,00
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-semibold text-white"
                        style={{ backgroundColor: preset.appearance.accentColor }}
                      >
                        Novo
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {preset.name}
                  </p>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {preset.theme === 'dark' ? 'Escuro' : 'Claro'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2 & 3: Mode, Surface & Accent Color */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            2. Modo e Fundo da Tela
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setThemeMode('light');
                flashSaved();
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                theme === 'light'
                  ? 'gf-accent-soft-active gf-accent-border'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Sun className="w-4 h-4" />
              Modo Claro
            </button>
            <button
              type="button"
              onClick={() => {
                setThemeMode('dark');
                flashSaved();
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                theme === 'dark'
                  ? 'gf-accent-soft-active gf-accent-border'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Moon className="w-4 h-4" />
              Modo Escuro
            </button>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Estilo de Superfície
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SURFACE_OPTIONS.map((surf) => {
                const active = appearance.surfaceStyle === surf.id;
                return (
                  <button
                    key={surf.id}
                    type="button"
                    onClick={() => patchAppearance({ surfaceStyle: surf.id as SurfaceStyle })}
                    className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                      active
                        ? 'gf-accent-border bg-slate-50 dark:bg-slate-800/70'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded border border-slate-300 dark:border-slate-600 shrink-0 mt-0.5"
                      style={{
                        backgroundColor: theme === 'dark' ? surf.darkBg : surf.lightBg,
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {surf.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {surf.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            3. Cor Principal de Destaque
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Define a cor dos botões principais, menu selecionado e destaques. Valores de receita (verde) e despesa (vermelho) continuam intuitivos.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ACCENT_SWATCHES.map((swatch) => {
              const active =
                appearance.accentColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => patchAppearance({ accentColor: swatch.hex })}
                  className={`p-2.5 rounded-lg border flex items-center gap-2 text-left transition-colors ${
                    active
                      ? 'gf-accent-border bg-slate-50 dark:bg-slate-800/70'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center text-white"
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {active && <Check className="w-3 h-3" />}
                  </span>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                    {swatch.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Cor personalizada:
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={appearance.accentColor}
                onChange={(e) => patchAppearance({ accentColor: e.target.value })}
                aria-label="Escolher cor personalizada"
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent p-0.5"
              />
              <span className="text-xs font-mono uppercase text-slate-600 dark:text-slate-300">
                {appearance.accentColor}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Section 4: Typography */}
      <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 gf-accent-text shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              4. Tipografia (Fontes)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Escolha a família de letras para títulos, textos e números financeiros.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FONT_PAIRINGS.map((fp) => {
            const active = appearance.fontPairing === fp.id;
            return (
              <button
                key={fp.id}
                type="button"
                onClick={() => patchAppearance({ fontPairing: fp.id as FontPairingId })}
                className={`p-4 rounded-xl border text-left transition-colors space-y-2 ${
                  active
                    ? 'gf-accent-border bg-slate-50 dark:bg-slate-800/70'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {fp.name}
                  </span>
                  {active && <Check className="w-4 h-4 gf-accent-text shrink-0" />}
                </div>
                <p
                  className="text-base font-bold text-slate-900 dark:text-white"
                  style={{ fontFamily: fp.headingStack }}
                >
                  Resumo Financeiro
                </p>
                <p
                  className="text-sm font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400"
                  style={{ fontFamily: fp.monoStack }}
                >
                  R$ 4.250,00
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {fp.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 5: Corners & Density + Live Card Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-center gap-2">
            <Layout className="w-4 h-4 gf-accent-text shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              5. Cantos e Espaçamento
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Formato dos Cantos
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {RADIUS_OPTIONS.map((rad) => {
                const active = appearance.radiusStyle === rad.id;
                return (
                  <button
                    key={rad.id}
                    type="button"
                    onClick={() => patchAppearance({ radiusStyle: rad.id as RadiusStyle })}
                    className={`py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      active
                        ? 'gf-accent-soft-active gf-accent-border'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {rad.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Espaçamento da Tela
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {DENSITY_OPTIONS.map((den) => {
                const active = appearance.density === den.id;
                return (
                  <button
                    key={den.id}
                    type="button"
                    onClick={() => patchAppearance({ density: den.id as DensityStyle })}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'gf-accent-border bg-slate-50 dark:bg-slate-800/70'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {den.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {den.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Live Miniature Preview Card */}
        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Prévia ao Vivo
          </h3>
          <div className="p-4 rounded-xl gf-canvas border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saldo Previsto do Mês
                </p>
                <p
                  className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5"
                  style={{ fontFamily: activeFont.monoStack }}
                >
                  R$ 4.250,00
                </p>
              </div>
              <button
                type="button"
                className="px-3.5 py-2 text-xs font-semibold rounded-lg gf-accent-btn whitespace-nowrap"
              >
                Botão Principal
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Receitas</p>
                <p
                  className="text-sm font-bold tabular-nums text-[#16A34A] mt-0.5"
                  style={{ fontFamily: activeFont.monoStack }}
                >
                  +R$ 6.800,00
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Despesas</p>
                <p
                  className="text-sm font-bold tabular-nums text-[#DC2626] mt-0.5"
                  style={{ fontFamily: activeFont.monoStack }}
                >
                  -R$ 2.550,00
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
