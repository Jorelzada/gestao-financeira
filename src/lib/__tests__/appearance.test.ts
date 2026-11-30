import { describe, expect, it } from 'vitest';
import {
  ACCENT_SWATCHES,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  DEFAULT_STUDIO_APPEARANCE,
  STUDIO_THEMES,
  applyThemeSelection,
  getContrastForeground,
  hydrateStudioFromFirestoreCore,
  isValidHexColor,
  mapStudioToFirestoreCore,
  normalizeHexInput,
  resolveDesignTokens,
  resolveEffectiveThemeMode,
  sanitizeStudioAppearance,
} from '../appearance';
import { IDENTIFICATION_COLORS } from '../../components/ui/ColorPickerField';
import type { StudioAppearancePreferences } from '../../types/finance';

describe('appearance — Design System Tokens & Studio Preferences', () => {
  it('resolves all 8 predefined themes across both light and dark modes with valid tokens', () => {
    expect(STUDIO_THEMES).toHaveLength(8);
    const expectedIds = [
      'midnight',
      'graphite',
      'emerald',
      'violet',
      'ocean',
      'paper',
      'classic',
      'high_contrast',
    ];
    expect(STUDIO_THEMES.map((t) => t.id)).toEqual(expectedIds);

    for (const theme of STUDIO_THEMES) {
      for (const mode of ['light', 'dark'] as const) {
        const prefs: StudioAppearancePreferences = {
          ...DEFAULT_STUDIO_APPEARANCE,
          themeId: theme.id,
          appearanceMode: mode,
          useCustomAccent: false,
        };
        const tokens = resolveDesignTokens(prefs, false);

        expect(tokens.effectiveMode).toBe(mode);
        expect(isValidHexColor(tokens.background)).toBe(true);
        expect(isValidHexColor(tokens.foreground)).toBe(true);
        expect(isValidHexColor(tokens.surface)).toBe(true);
        expect(isValidHexColor(tokens.surfaceSecondary)).toBe(true);
        expect(isValidHexColor(tokens.primary)).toBe(true);
        expect(['#FFFFFF', '#0F172A']).toContain(tokens.primaryForeground);
        expect(isValidHexColor(tokens.success)).toBe(true);
        expect(isValidHexColor(tokens.danger)).toBe(true);
        expect(isValidHexColor(tokens.warning)).toBe(true);
        expect(tokens.charts).toHaveLength(6);
        tokens.charts.forEach((c) => expect(isValidHexColor(c)).toBe(true));
      }
    }
  });

  it('resolves automatic appearance mode based on OS preference', () => {
    expect(resolveEffectiveThemeMode('light', true)).toBe('light');
    expect(resolveEffectiveThemeMode('dark', false)).toBe('dark');
    expect(resolveEffectiveThemeMode('auto', false)).toBe('light');
    expect(resolveEffectiveThemeMode('auto', true)).toBe('dark');
  });

  it('validates, normalizes HEX colors and computes accessible foreground contrast', () => {
    expect(isValidHexColor('#2563EB')).toBe(true);
    expect(isValidHexColor('#0f172a')).toBe(true);
    expect(isValidHexColor('2563EB')).toBe(false);
    expect(isValidHexColor('#12345')).toBe(false);

    expect(normalizeHexInput('2563eb')).toBe('#2563EB');
    expect(normalizeHexInput('  #059669  ')).toBe('#059669');
    expect(normalizeHexInput('#ZZZ')).toBeNull();

    expect(getContrastForeground('#0F172A')).toBe('#FFFFFF');
    expect(getContrastForeground('#2563EB')).toBe('#FFFFFF');
    expect(getContrastForeground('#FACC15')).toBe('#0F172A');
    expect(getContrastForeground('#FFFFFF')).toBe('#0F172A');
  });

  it('applies custom accent color only when useCustomAccent is enabled without overriding semantic colors', () => {
    const custom: StudioAppearancePreferences = {
      ...DEFAULT_STUDIO_APPEARANCE,
      themeId: 'classic',
      appearanceMode: 'light',
      accentColor: '#7C3AED',
      useCustomAccent: true,
    };

    const tokens = resolveDesignTokens(custom, false);
    expect(tokens.primary).toBe('#7C3AED');
    expect(tokens.success).toBe('#16A34A');
    expect(tokens.danger).toBe('#DC2626');

    const withThemeAccent = resolveDesignTokens({ ...custom, useCustomAccent: false }, false);
    expect(withThemeAccent.primary).toBe('#2563EB');
  });

  it('sanitizes malformed studio preferences, clamps numeric bounds, and deduplicates dashboard widgets', () => {
    const dirty = {
      appearanceMode: 'invalid_mode',
      themeId: 'nonexistent',
      accentColor: 'not-a-hex',
      shadowIntensity: 999,
      charts: {
        lineWidth: 0.2,
        style: 'unknown',
      },
      dashboard: {
        widgetOrder: ['cashflow', 'cashflow', 'unknown_widget', 'kpis'],
        hiddenWidgets: ['invoices_budgets', 'invoices_budgets', 'bogus'],
      },
    } as unknown as Partial<StudioAppearancePreferences>;

    const clean = sanitizeStudioAppearance(dirty);

    expect(clean.appearanceMode).toBe(DEFAULT_STUDIO_APPEARANCE.appearanceMode);
    expect(clean.themeId).toBe(DEFAULT_STUDIO_APPEARANCE.themeId);
    expect(clean.accentColor).toBe(DEFAULT_STUDIO_APPEARANCE.accentColor);
    expect(clean.shadowIntensity).toBe(100);
    expect(clean.charts.lineWidth).toBe(1.5);
    expect(clean.charts.style).toBe(DEFAULT_STUDIO_APPEARANCE.charts.style);

    expect(clean.dashboard.widgetOrder).toHaveLength(DEFAULT_DASHBOARD_WIDGET_ORDER.length);
    expect(clean.dashboard.widgetOrder[0]).toBe('cashflow');
    expect(clean.dashboard.widgetOrder[1]).toBe('kpis');
    expect(new Set(clean.dashboard.widgetOrder).size).toBe(DEFAULT_DASHBOARD_WIDGET_ORDER.length);
    expect(clean.dashboard.hiddenWidgets).toEqual(['invoices_budgets']);

    // Lower clamp check as well
    const lowClamp = sanitizeStudioAppearance({
      shadowIntensity: -25,
      charts: { ...DEFAULT_STUDIO_APPEARANCE.charts, lineWidth: 12 },
    });
    expect(lowClamp.shadowIntensity).toBe(0);
    expect(lowClamp.charts.lineWidth).toBe(4);
  });

  it('updates theme selection cleanly, resetting custom accent override while preserving auto mode', () => {
    const current: StudioAppearancePreferences = {
      ...DEFAULT_STUDIO_APPEARANCE,
      appearanceMode: 'auto',
      useCustomAccent: true,
      accentColor: '#BE123C',
    };

    const next = applyThemeSelection(current, 'emerald');
    expect(next.themeId).toBe('emerald');
    expect(next.useCustomAccent).toBe(false);
    expect(next.appearanceMode).toBe('auto');
    expect(next.fontPairing).toBe('manrope');
    expect(next.cardStyle).toBe('soft');
    expect(next.surfaceTint).toBe('theme');

    const explicitMode = applyThemeSelection(
      { ...DEFAULT_STUDIO_APPEARANCE, appearanceMode: 'light', useCustomAccent: true },
      'midnight'
    );
    expect(explicitMode.appearanceMode).toBe('dark');
    expect(explicitMode.useCustomAccent).toBe(false);
    expect(explicitMode.accentColor).toBe('#3B82F6');
  });

  it('maps studio preferences strictly to the 6-key Firestore-safe appearance schema and hydrates back', () => {
    const studio: StudioAppearancePreferences = {
      ...DEFAULT_STUDIO_APPEARANCE,
      appearanceMode: 'dark',
      themeId: 'midnight',
      accentColor: '#0EA5E9',
      useCustomAccent: true,
      surfaceTint: 'slate',
      radiusStyle: 'extra_rounded',
      fontPairing: 'outfit',
      density: 'compact',
    };

    const mapped = mapStudioToFirestoreCore(studio, 'dark');
    expect(mapped.theme).toBe('dark');
    expect(Object.keys(mapped.appearance).sort()).toEqual([
      'accentColor',
      'density',
      'fontPairing',
      'presetId',
      'radiusStyle',
      'surfaceStyle',
    ]);
    expect(mapped.appearance).toEqual({
      presetId: 'custom',
      accentColor: '#0EA5E9',
      fontPairing: 'outfit',
      surfaceStyle: 'slate',
      radiusStyle: 'soft',
      density: 'compact',
    });

    const hydrated = hydrateStudioFromFirestoreCore(mapped.appearance, mapped.theme);
    expect(hydrated.appearanceMode).toBe('dark');
    expect(hydrated.useCustomAccent).toBe(true);
    expect(hydrated.accentColor).toBe('#0EA5E9');
    expect(hydrated.fontPairing).toBe('outfit');
    expect(hydrated.surfaceTint).toBe('slate');
    expect(hydrated.radiusStyle).toBe('extra_rounded');
    expect(hydrated.density).toBe('compact');
  });

  it('applies high contrast accessibility mode over base theme tokens', () => {
    const hcPrefs: StudioAppearancePreferences = {
      ...DEFAULT_STUDIO_APPEARANCE,
      themeId: 'paper',
      appearanceMode: 'light',
      accessibility: {
        ...DEFAULT_STUDIO_APPEARANCE.accessibility,
        highContrast: true,
        strongFocus: true,
      },
    };
    const tokens = resolveDesignTokens(hcPrefs, false);
    expect(tokens.background).toBe('#FFFFFF');
    expect(tokens.foreground).toBe('#000000');
    expect(tokens.border).toBe('#111827');
    expect(tokens.focus).toBe('#0F172A');
  });

  it('exposes broad identification and accent color palettes (>= 10 unique valid HEX colors)', () => {
    expect(IDENTIFICATION_COLORS.length).toBeGreaterThanOrEqual(10);
    const idHexes = IDENTIFICATION_COLORS.map((c) => c.hex);
    expect(new Set(idHexes).size).toBe(idHexes.length);
    for (const hex of idHexes) {
      expect(isValidHexColor(hex)).toBe(true);
    }

    expect(ACCENT_SWATCHES.length).toBeGreaterThanOrEqual(10);
    const accentHexes = ACCENT_SWATCHES.map((c) => c.hex);
    expect(new Set(accentHexes).size).toBe(accentHexes.length);
    for (const hex of accentHexes) {
      expect(isValidHexColor(hex)).toBe(true);
    }
  });
});
