import { Check, Pipette } from 'lucide-react';

export interface IdentificationColorOption {
  hex: string;
  label: string;
}

export const IDENTIFICATION_COLORS: IdentificationColorOption[] = [
  { hex: '#2563EB', label: 'Azul Royal' },
  { hex: '#0284C7', label: 'Azul Céu' },
  { hex: '#0D9488', label: 'Turquesa' },
  { hex: '#059669', label: 'Esmeralda' },
  { hex: '#16A34A', label: 'Verde' },
  { hex: '#65A30D', label: 'Verde Lima' },
  { hex: '#CA8A04', label: 'Amarelo Ouro' },
  { hex: '#D97706', label: 'Âmbar' },
  { hex: '#EA580C', label: 'Laranja' },
  { hex: '#DC2626', label: 'Vermelho' },
  { hex: '#E11D48', label: 'Rubi' },
  { hex: '#DB2777', label: 'Rosa' },
  { hex: '#7C3AED', label: 'Roxo' },
  { hex: '#4F46E5', label: 'Índigo' },
  { hex: '#475569', label: 'Grafite' },
  { hex: '#0F172A', label: 'Preto Ardósia' },
];

function normalizeHex(hex: string): string {
  const upper = hex.trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(upper) ? upper : '#2563EB';
}

interface ColorPickerFieldProps {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
  compact?: boolean;
}

export function ColorPickerField({
  value,
  onChange,
  label,
  compact = false,
}: ColorPickerFieldProps) {
  const normalizedValue = normalizeHex(value);
  const matchedPreset = IDENTIFICATION_COLORS.find((c) => c.hex === normalizedValue);
  const isCustomColor = !matchedPreset;

  const sizeClass = compact ? 'w-6 h-6 rounded-md' : 'w-7 h-7 rounded-lg';
  const iconClass = compact ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <div>
      {label && (
        <div className="flex items-center justify-between gap-2 mb-2">
          <label className="block text-xs font-medium gf-text-muted">
            {label}
          </label>
          <span className="text-[11px] gf-text-muted font-mono tabular-nums">
            {matchedPreset ? matchedPreset.label : normalizedValue}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {IDENTIFICATION_COLORS.map((opt) => {
          const isSelected = normalizedValue === opt.hex;
          return (
            <button
              key={opt.hex}
              type="button"
              onClick={() => onChange(opt.hex)}
              title={opt.label}
              aria-label={`Cor ${opt.label}`}
              aria-pressed={isSelected}
              className={`${sizeClass} inline-flex items-center justify-center transition-transform cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-offset-2 ring-[var(--gf-focus)] scale-105'
                  : 'hover:scale-105'
              }`}
              style={{ backgroundColor: opt.hex }}
            >
              {isSelected && <Check className={`${iconClass} text-white drop-shadow-sm`} />}
            </button>
          );
        })}

        <label
          title="Escolher cor personalizada"
          aria-label="Escolher cor personalizada"
          className={`${sizeClass} relative inline-flex items-center justify-center border border-dashed gf-border-base cursor-pointer transition-transform hover:scale-105 ${
            isCustomColor
              ? 'ring-2 ring-offset-2 ring-[var(--gf-focus)] scale-105 border-solid'
              : 'gf-surface-secondary gf-text-muted'
          }`}
          style={isCustomColor ? { backgroundColor: normalizedValue } : undefined}
        >
          <input
            type="color"
            value={normalizedValue}
            onChange={(e) => onChange(normalizeHex(e.target.value))}
            className="sr-only"
            aria-label="Cor personalizada"
          />
          {isCustomColor ? (
            <Check className={`${iconClass} text-white drop-shadow-sm`} />
          ) : (
            <Pipette className={iconClass} />
          )}
        </label>
      </div>
    </div>
  );
}
