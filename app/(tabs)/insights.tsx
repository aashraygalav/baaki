import { useDashboard } from '../../src/Dashboard';
import { InsightsPanel } from '../../src/InsightsPanel';
import { TransactionHistory } from '../../src/TransactionHistory';

export default function InsightsScreen() {
  const { book, transactions, date, hidden, selection, setSelection, filters, setFilters, toggleAmounts, entryRow } = useDashboard();
  if (filters && !hidden) {
    const back = () => setFilters(null);
    return <TransactionHistory entries={transactions} categories={book.categories} filters={filters} onFilter={setFilters}
      hidden={hidden} onBack={back} onClose={back} renderRow={entryRow} />;
  }
  return <InsightsPanel book={book} transactions={transactions} date={date} selected={selection}
    choose={setSelection} onReveal={toggleAmounts} hidden={hidden} onHistory={setFilters} renderRow={entryRow} />;
}
