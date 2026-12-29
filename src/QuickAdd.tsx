import { AuroraCard } from './AuroraCard';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatMoney, type Shortcut } from './finance';
import { Icon, categoryIcon } from './Icon';
import { colors, fonts } from './theme';

export function QuickAdd({ shortcuts, hidden, compact, onAdd, onManage, onLog, onEdit }: {
  shortcuts: readonly Shortcut[];
  hidden: boolean;
  compact: boolean;
  onAdd: () => void;
  onManage: () => void;
  onLog: (shortcut: Shortcut) => void;
  onEdit: (shortcut: Shortcut) => void;
}) {
  const [width, setWidth] = useState(0);
  const tileWidth = width > 0 ? Math.max(88, (width - (shortcuts.length > 3 ? 40 : 16)) / 3) : 96;

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>Quick add</Text>
        <View style={styles.tools}>
          {shortcuts.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel="Edit shortcuts"
              onPress={onManage} style={styles.tool}>
              <Icon name="edit" size={16} color={colors.muted} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Add shortcut"
            onPress={onAdd} style={styles.tool}>
            <Icon name="add" size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>
      {shortcuts.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={shortcuts.length > 3}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          contentContainerStyle={styles.tiles}>
          {shortcuts.map((shortcut) => {
            const price = formatMoney(shortcut.paise, hidden);
            return (
              <Pressable key={shortcut.id} accessibilityRole="button"
                accessibilityLabel={hidden ? shortcut.title : `${shortcut.title} ${price}`}
                onPress={() => onLog(shortcut)} onLongPress={() => onEdit(shortcut)}
                style={({ pressed }) => pressed && styles.pressed}>
                <AuroraCard compact style={[styles.tile, { width: Math.max(tileWidth, 40 + price.length * 10) }]}>
                  <Icon name={shortcut.id === 'chai' ? 'coffee' : categoryIcon(shortcut.category)}
                    size={compact ? 16 : 18} color={colors.muted} />
                  <View style={styles.tileCopy}>
                    <Text numberOfLines={1} style={styles.name}>{shortcut.title}</Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>{price}</Text>
                  </View>
                </AuroraCard>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : <Text style={styles.empty}>Pin a purchase you make often.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 16 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 17, fontFamily: fonts.strong },
  tools: { flexDirection: 'row', marginRight: -12, alignItems: 'center' },
  tool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tiles: { gap: 8, paddingVertical: 2 },
  tile: {
    minHeight: 64, marginVertical: 0, borderRadius: 12,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 8, paddingVertical: 8, paddingHorizontal: 4,
  },
  pressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
  tileCopy: { flexShrink: 1, minWidth: 0 },
  name: { color: colors.muted, fontSize: 13, fontFamily: fonts.medium },
  amount: { color: colors.text, fontSize: 15, fontFamily: fonts.strong, fontVariant: ['tabular-nums'] },
  empty: { color: colors.muted, fontFamily: fonts.regular, fontSize: 14, paddingVertical: 12 },
});
