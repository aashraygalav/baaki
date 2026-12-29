import { View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { colors } from './theme';

// Adjacent amounts give the exact values. The ticks show the proportion.
export function TickScale({ fraction, color = colors.link, ticks = 50 }: {
  fraction: number; color?: string; ticks?: number;
}) {
  const filled = Math.round(Math.min(1, Math.max(0, fraction)) * ticks);
  return <View pointerEvents="none">
    <Svg accessible={false} width="100%" height={24} viewBox={`0 0 ${ticks * 6} 24`} preserveAspectRatio="none">
      {Array.from({ length: ticks }, (_, i) => {
        const x = i * 6 + 3;
        return <Line key={i} x1={x} x2={x} y1={i % 5 === 0 ? 1 : 7} y2={23}
          stroke={i < filled ? color : colors.ringTrack} strokeWidth={3} strokeLinecap="round" />;
      })}
    </Svg>
  </View>;
}
