import { useState } from 'react';
import { Text, View } from 'react-native';
import { Choice, Field } from './Fields';
import { formatMoney, parseAmount } from './finance';
import { outstanding, type Share } from './planning';
import { DetailRow, sheetStyles as ui } from './Sheet';
import { isDate, shortDate } from './dates';

export function SplitFields({ shares, change, today, price, adding, setAdding }: {
  adding: boolean; setAdding: (value: boolean) => void;
  shares: Share[]; change: (shares: Share[]) => void; today: string; price: number;
}) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [error, warn] = useState('');
  const remaining = price - shares.reduce((sum, item) => sum + item.owed, 0);
  function add() {
    const owed = parseAmount(value);
    if (!name.trim() || shares.some(item => item.name.toLowerCase() === name.trim().toLowerCase())) {
      return warn('Use a different name for each friend.');
    }
    if (!owed || owed > remaining) return warn('Enter a positive share within the remaining amount.');
    change([...shares, { name: name.trim(), owed, receipts: [] }]);
    setName('');
    setValue('');
    warn('');
    setAdding(false);
  }
  return <>
    {shares.length > 0 && <>
      <DetailRow label="Your share" value={formatMoney(remaining)} />
      <Text style={ui.paragraph}>The full purchase counts until your friends pay you back.</Text>
    </>}
    {shares.map((share, index) => <Friend key={share.name} share={share} today={today}
      update={next => change(shares.map((item, i) => i === index ? next : item))}
      remove={() => change(shares.filter((_, i) => i !== index))} />)}
    {adding && <>
      <Field label="Friend’s name" value={name} change={setName} />
      <Field label="Their share in rupees" value={value} change={setValue} numeric />
      {!!error && <Text style={ui.paragraph}>{error}</Text>}
    </>}
    <View style={[ui.chipRow, { marginTop: 12 }]}>
      {adding && <Choice label="Add share" selected press={add} />}
      <Choice label={adding ? 'Cancel split' : shares.length ? 'Add another friend' : 'Split with friends'}
        selected={false} press={() => setAdding(!adding)} />
    </View>
    {(shares.length > 0 || adding) && <Text style={ui.paragraph}>Tap Save below to apply changes.</Text>}
  </>;
}

function Friend({ share, update, today, remove }: {
  share: Share; update: (share: Share) => void; today: string; remove: () => void;
}) {
  const [value, change] = useState('');
  const [paidOn, pick] = useState(today);
  const [collect, open] = useState(false);
  const [invalid, warn] = useState(false);
  const left = outstanding(share);
  function apply() {
    const paise = parseAmount(value);
    if (!paise || paise > left || !isDate(paidOn) || paidOn > today) return warn(true);
    update({ ...share, receipts: [...share.receipts, { date: paidOn, paise }] });
    open(false);
    change('');
    warn(false);
  }
  return <>
    <DetailRow label={share.name} value={left ? formatMoney(left) + ' owed' : 'Settled'} />
    {share.receipts.map((receipt, i) => <DetailRow key={i} label={'Repaid · ' + shortDate(receipt.date)}
      value={formatMoney(receipt.paise)} />)}
    {collect && <>
      <Field label="Received in rupees" value={value} change={change} numeric />
      <Field label="Repayment date" value={paidOn} change={pick} hint="YYYY-MM-DD" />
    </>}
    {invalid && <Text style={ui.paragraph}>Enter up to {formatMoney(left)} and a valid date through today.</Text>}
    <View style={ui.chipRow}>
      {left > 0 && <Choice label={collect ? 'Apply repayment' : 'Record repayment'} selected={collect}
        press={() => collect ? apply() : open(true)} />}
      {share.receipts.length > 0
        ? <Choice label="Undo last repayment" selected={false}
            press={() => update({ ...share, receipts: share.receipts.slice(0, -1) })} />
        : <Choice label="Remove share" selected={false} press={remove} />}
    </View>
  </>;
}
