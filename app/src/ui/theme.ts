import { useColorScheme } from 'react-native';

export interface Theme {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  danger: string;
  warning: string;
  save: string;
  skip: string;
  scrim: string;
}

const light: Theme = {
  isDark: false,
  background: '#f6f7f9',
  surface: '#ffffff',
  surfaceMuted: '#eceef2',
  text: '#16181d',
  textMuted: '#5b6270',
  border: '#d9dce3',
  primary: '#1b5fd1',
  onPrimary: '#ffffff',
  primaryContainer: '#dbe7fb',
  onPrimaryContainer: '#0b2c63',
  danger: '#b3261e',
  warning: '#b45309',
  save: '#1f7a4d',
  skip: '#a8442f',
  scrim: 'rgba(0,0,0,0.4)',
};

const dark: Theme = {
  isDark: true,
  background: '#101216',
  surface: '#1a1d23',
  surfaceMuted: '#252932',
  text: '#eceef2',
  textMuted: '#a1a8b6',
  border: '#33384a',
  primary: '#8db4ff',
  onPrimary: '#06214f',
  primaryContainer: '#1e3a6b',
  onPrimaryContainer: '#dbe7fb',
  danger: '#f2b8b5',
  warning: '#ffb95c',
  save: '#7fd3a5',
  skip: '#f0a090',
  scrim: 'rgba(0,0,0,0.6)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
