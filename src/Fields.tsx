import { Pressable, Text, TextInput } from 'react-native';
import { sheetStyles as ui } from './Sheet';
import { colors } from './theme';

export function Field({ label, value, change, numeric = false, hint }: {
  label: string; value: string; change: (value: string) => void; numeric?: boolean; hint?: string;
}) {
  return <>
    <Text style={ui.section}>{label}</Text>
    <TextInput accessibilityLabel={label} style={ui.field} placeholderTextColor={colors.muted}
      placeholder={hint} keyboardType={numeric ? 'decimal-pad' : 'default'} maxLength={numeric ? 13 : 60}
      value={value} onChangeText={change} />
  </>;
}

export function Choice({ label, selected, press }: { label: string; selected: boolean; press: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={press}
    style={[ui.chip, selected && ui.chipSelected]}><Text style={ui.chipText}>{label}</Text></Pressable>;
}
