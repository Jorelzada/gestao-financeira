import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFinanceData } from '../../contexts/FinanceDataContext';
import { formatMonthLabel, shiftMonth } from '../../lib/financeMath';

export function MonthNavigator() {
  const { activeMonth, setActiveMonth } = useFinanceData();

  return (
    <div className="inline-flex items-center rounded-lg border gf-border-base gf-surface-secondary">
      <button
        type="button"
        onClick={() => setActiveMonth(shiftMonth(activeMonth, -1))}
        aria-label="Mês anterior"
        className="p-2 gf-text-muted hover:gf-text transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <span className="px-2.5 text-xs font-medium gf-text whitespace-nowrap tabular-nums">
        {formatMonthLabel(activeMonth)}
      </span>
      <button
        type="button"
        onClick={() => setActiveMonth(shiftMonth(activeMonth, 1))}
        aria-label="Próximo mês"
        className="p-2 gf-text-muted hover:gf-text transition-colors"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
