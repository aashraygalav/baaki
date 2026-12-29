import { useEffect } from 'react';
import { useDashboard } from '../../src/Dashboard';
import { BudgetPanels } from '../../src/BudgetPanels';
import { ensureBudgets } from '../../src/budget';

export default function BudgetScreen() {
  const { ledger, book, selected, summary, date, hidden, busy, error, transfer, setTransfer, onChange } = useDashboard();
  useEffect(() => {
    if (transfer) setTransfer(undefined);
  }, [transfer, setTransfer]);
  return (
    <BudgetPanels key={selected?.start ?? 'between-budgets'} ledger={ledger} book={book} active={selected}
      cash={summary.available} date={date} hidden={hidden} busy={busy} error={error}
      transfer={transfer} change={(update) => onChange((old) => ({
        ...old, budgets: update(ensureBudgets(old, date)),
      }))} />
  );
}
