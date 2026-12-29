import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

export function Sheet({ title, onClose, children, pinned, scrollKey }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  pinned?: ReactNode;
  scrollKey?: string;
}) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollKey) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss details"
          onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom) }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose}
              style={styles.close}>
              <Icon name="close" color={colors.muted} size={22} />
            </Pressable>
          </View>
          {pinned && <View style={styles.pinned}>{pinned}</View>}
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={styles.scroll}
            contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function DetailRow({ label, value, color = colors.text }: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, { color }]}>{value}</Text>
    </View>
  );
}

export const sheetStyles = StyleSheet.create({
  section: { color: colors.text, fontSize: 14, fontFamily: fonts.medium, marginTop: 20, marginBottom: 8 },
  groupTitle: { color: colors.text, fontFamily: fonts.strong, fontSize: 18, marginTop: 16, marginBottom: 8 },
  field: { backgroundColor: colors.surface, color: colors.text, minHeight: 48, paddingHorizontal: 12,
    paddingVertical: 8, borderRadius: 10, fontSize: 16, fontFamily: fonts.regular, minWidth: 0, fontVariant: ['tabular-nums'] },
  paragraph: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.surface, borderColor: colors.surface, borderWidth: 1, borderRadius: 10, minHeight: 44, maxWidth: '100%',
    paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', alignItems: 'center',
  },
  chipSelected: { borderColor: colors.link, backgroundColor: colors.selected },
  chipText: { color: colors.text, fontSize: 14, fontFamily: fonts.medium },
  primary: {
    backgroundColor: colors.action, borderRadius: 12, minHeight: 52, marginTop: 20,
    padding: 12, alignItems: 'center', justifyContent: 'center',
  },
  primaryText: { color: colors.onAction, fontSize: 16, fontFamily: fonts.strong },
  pressed: { opacity: 0.76 },
});

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#000A', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%', maxWidth: 480, maxHeight: '92%', backgroundColor: colors.sheet,
    borderTopLeftRadius: 20, borderTopRightRadius: 20, flexShrink: 1,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 12, minHeight: 64, paddingLeft: 20, paddingRight: 12,
  },
  title: { color: colors.text, fontSize: 24, letterSpacing: -0.5, fontFamily: fonts.medium, flexShrink: 1 },
  close: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  pinned: { paddingHorizontal: 20 },
  content: { paddingHorizontal: 20, paddingBottom: 12 },
  detail: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
    minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line,
    paddingVertical: 12, columnGap: 16, rowGap: 4,
  },
  detailLabel: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14, flexShrink: 1 },
  detailValue: { flexShrink: 1, fontSize: 15, fontFamily: fonts.medium, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
