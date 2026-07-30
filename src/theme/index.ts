import {Platform, ViewStyle} from 'react-native';

/**
 * Design tokens for the whole app. React Native has no CSS, so the
 * "stylesheet" is these plain JavaScript objects — screens and
 * components compose them via StyleSheet.create. Changing a token here
 * restyles every surface that references it.
 *
 * Brand: deep navy for structure/typography, teal for actions/accents.
 */

// Raw brand ramps — reference these when a token below isn't enough.
export const palette = {
  navy900: '#0A162E',
  navy800: '#0E1F3D',
  navy700: '#13294B',
  navy600: '#1B3A63',
  navy500: '#274B7C',
  navy100: '#E7ECF4',
  navy050: '#F1F4F9',

  teal600: '#0C7C74',
  teal500: '#0F9E92',
  teal400: '#16BFAF',
  teal300: '#54D6C7',
  teal100: '#D6F3EF',

  white: '#FFFFFF',
  slate600: '#54627A',
  slate400: '#8A97AC',
  slate200: '#D5DCE6',
} as const;

export const colors = {
  // Surfaces
  background: '#EEF2F8',
  surface: palette.white,
  surfaceAlt: '#F5F8FC',
  surfaceDark: palette.navy700,
  surfaceDarkAlt: palette.navy600,

  // Brand
  primary: palette.teal500,
  primaryDark: palette.teal600,
  primaryBright: palette.teal400,
  primarySoft: palette.teal100,
  navy: palette.navy700,
  navyDeep: palette.navy900,
  navySoft: palette.navy100,

  // Status
  success: '#12A45E',
  successSoft: '#DCF3E7',
  danger: '#E1443B',
  dangerSoft: '#FBE4E2',
  warning: '#E9962B',
  warningSoft: '#FCEFDC',

  // Text
  textPrimary: '#0E1B33',
  textSecondary: palette.slate600,
  textMuted: palette.slate400,
  textInverse: palette.white,
  textOnDark: '#DCE6F4',
  textOnDarkMuted: '#93A4C0',

  // Lines & inactive
  border: '#DCE3EC',
  borderStrong: palette.slate200,
  offline: palette.slate400,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: {fontSize: 30, fontWeight: '800' as const, letterSpacing: -0.5},
  title: {fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3},
  heading: {fontSize: 17, fontWeight: '600' as const},
  body: {fontSize: 14, fontWeight: '400' as const},
  caption: {fontSize: 12, fontWeight: '400' as const},
  stat: {fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.4},
  overline: {fontSize: 11, fontWeight: '700' as const, letterSpacing: 0.8},
} as const;

/**
 * Cross-platform elevation. iOS reads the shadow* props; Android reads
 * elevation. Spread onto any View style to lift it off the background.
 */
function elevation(level: 'sm' | 'md' | 'lg', shadowColor: string = palette.navy900): ViewStyle {
  const config = {
    sm: {radius: 6, offset: 2, opacity: 0.08, elevation: 2},
    md: {radius: 14, offset: 6, opacity: 0.12, elevation: 5},
    lg: {radius: 26, offset: 12, opacity: 0.18, elevation: 10},
  }[level];
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor,
      shadowOpacity: config.opacity,
      shadowRadius: config.radius,
      shadowOffset: {width: 0, height: config.offset},
    },
    default: {
      shadowColor,
      elevation: config.elevation,
    },
  })!;
}

export const shadow = {
  sm: elevation('sm'),
  md: elevation('md'),
  lg: elevation('lg'),
  /** Colored glow under teal action buttons. */
  primary: elevation('md', palette.teal600),
} as const;
