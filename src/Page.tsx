import { useCallback, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Icon } from './Icon';
import { colors, fonts } from './theme';

export function Page({ title, children, onBack, pinned, scrollKey, action }: {
  title: string;
  children: ReactNode;
  onBack?: () => void;
  pinned?: ReactNode;
  scrollKey?: string;
  action?: ReactNode;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollKey) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  useFocusEffect(useCallback(() => {
    if (!onBack || Platform.OS !== 'android') return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => handler.remove();
  }, [onBack]));

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.heading}>
        {onBack && (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.back}>
            <Icon name="left" size={23} color={colors.text} />
          </Pressable>
        )}
        <Text accessibilityRole="header" style={[styles.title, onBack && styles.innerTitle]}>{title}</Text>
        {action}
      </View>
      {pinned && <View style={styles.pinned}>{pinned}</View>}
      <ScrollView ref={scroll} style={styles.scroll} keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  heading: { minHeight: 68, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontFamily: fonts.medium, fontSize: 32, letterSpacing: -1, flex: 1 },
  innerTitle: { fontSize: 24, letterSpacing: -0.5 },
  back: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginLeft: -12 },
  pinned: { paddingHorizontal: 20 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 36, paddingTop: 8 },
});
