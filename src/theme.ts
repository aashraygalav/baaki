// Design pass guided by Unslop by Damir Sokolovsky, CC BY 4.0.
// https://github.com/heydamir/unslop
import type { Pace } from './finance';

export const fonts = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  strong: 'DMSans_600SemiBold',
};

export const colors = {
  background: '#0D1012',
  sheet: '#171B1E',
  surface: '#22282C',
  selected: '#203836',
  line: '#2B3236',
  ringTrack: '#3B454A',
  text: '#F3F6F4',
  muted: '#BAC3C5',
  subtle: '#98A5A8',
  action: '#E4F6EF',
  onAction: '#0D1B18',
  link: '#92E1D1',
  warning: '#FFCA82',
  negative: '#FF8B85',
};

export const paceColors: Record<Pace, string> = {
  below: '#64E4CC',
  on: '#FFCA69',
  above: '#FD1B1B',
};
