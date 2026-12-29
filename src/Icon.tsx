import Svg, { Path } from 'react-native-svg';

const paths = {
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  eyeOff: 'M2 2L22 22M9 5Q17 3 22 12L19 16M5 8L2 12Q7 21 16 18',
  coffee: 'M3 9h14v6q0 5-5 5H8q-5 0-5-5ZM17 10h1a3 3 0 0 1 0 6h-1M6 3v2m4-2v2m4-2v2',
  bus: 'M5 18V6Q5 3 9 3h6q4 0 4 3v12H5ZM5 8h14M5 13h14M8 15.5h.2m7.6 0h.2M7 18v3m10-3v3',
  food: 'M4 3v6q0 2 3 2t3-2V3M7 3v18M18 3q-5 4-4 11h4V3v18',
  printer: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6ZM17 11h.2',
  home: 'M3 10l9-7 9 7v11h-6v-7H9v7H3Z',
  budget: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8M20 12h-5v4h5',
  add: 'M4 12h16M12 4v16',
  insights: 'M5 20v-8m7 8V4m7 16V9',
  planner: 'M3 6h18v15H3ZM7 3v5m10-5v5M3 11h18M7 15h2m4 0h2',
  close: 'M5 5l14 14M19 5L5 19',
  income: 'M18 6L6 18M6 6v12h12',
  phone: 'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2ZM10 18h4',
  study: 'M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 0-4-2-9 0ZM12 6v14',
  expense: 'M6 18L18 6M6 6h12v12',
  receipt: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2ZM8 9h8M8 13h6',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  edit: 'M4 16L16 4l4 4L8 20H4ZM14 6l4 4',
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  lock: 'M6 11h12v10H6ZM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
} as const;

export function categoryIcon(category: string) {
  switch (category) {
    case 'Food': return 'food';
    case 'Travel': return 'bus';
    case 'Rent & hostel': return 'home';
    case 'Study': return 'study';
    case 'Phone': return 'phone';
    default: return 'receipt';
  }
}

export function Icon({ name, size, color, strokeWidth = 1.5 }: {
  name: keyof typeof paths;
  size: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
      <Path d={paths[name]} fill="none" stroke={color} strokeWidth={strokeWidth}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
