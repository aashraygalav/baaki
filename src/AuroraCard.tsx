// From Uiverse.io by Gidarx - https://uiverse.io/Gidarx/clever-panther-6
// MIT License, Copyright (c) Gidarx (Gidarx)
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts } from './theme';
import { Icon } from './Icon';

export function ReportButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
    <Text style={styles.buttonText}>{label}</Text>
    <Icon name="right" color={colors.muted} size={18} />
  </Pressable>;
}

export function AuroraCard({ children, style, compact }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; compact?: boolean;
}) {
  return <View style={[styles.card, compact && styles.compact, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.sheet, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line,
    borderRadius: 16, padding: 20, gap: 12 },
  compact: { padding: 16, gap: 8 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, minHeight: 48 },
  pressed: { opacity: 0.65 },
  buttonText: { color: colors.muted, fontSize: 14, fontFamily: fonts.medium },
});
