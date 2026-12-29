// From Uiverse.io by PriyanshuGupta28 - https://uiverse.io/PriyanshuGupta28/thin-hound-49
// MIT License, Copyright (c) PriyanshuGupta28 (Priyanshu Gupta)
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { colors, fonts } from './theme';

const Stroke = Animated.createAnimatedComponent(Path);

export function InkCheckbox({ label, value, disabled, onValueChange }: {
  label: string; value: boolean; disabled?: boolean; onValueChange: (value: boolean) => void;
}) {
  const offset = useRef(new Animated.Value(value ? 0 : 400)).current;
  useEffect(() => {
    const animation = Animated.timing(offset, {
      toValue: value ? 0 : 400, duration: 180, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [value, offset]);
  return <Pressable accessibilityRole="checkbox" aria-checked={value} accessibilityLabel={label} disabled={disabled}
    accessibilityState={{ checked: value, disabled }} onPress={() => onValueChange(!value)}
    style={{ flexDirection: 'row', alignItems: 'center', overflow: 'hidden', minHeight: 52, opacity: disabled ? 0.5 : 1 }}>
    <Svg width={40} height={40} viewBox="0 0 95 95" accessible={false}>
      <Rect x={30} y={20} width={50} height={50} stroke={colors.muted} strokeWidth={2} fill="none" />
      <G transform="translate(0,-952.36222)">
        <Stroke d="m 56,963 c -102,122 6,9 7,9 17,-5 -66,69 -38,52 122,-77 -7,14 18,4 29,-11 45,-43 23,-4"
          stroke={colors.link} strokeWidth={3} fill="none" strokeDasharray={[400, 400]} strokeDashoffset={offset}
          opacity={value ? 1 : 0} />
      </G>
    </Svg>
    <Text selectable={false} style={{ flex: 1, color: colors.text, fontSize: 14, fontFamily: fonts.medium }}>{label}</Text>
  </Pressable>;
}
