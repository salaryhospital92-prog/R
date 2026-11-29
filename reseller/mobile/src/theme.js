import { Platform } from 'react-native'

// نفس ألوان اللوحة على الويب (src/styles.css): ورق دافئ وحبر عميق ولون واحد للعلامة (أخضر شعار رزق)
export const C = {
  ink: '#17161a', ink2: '#45434a', mute: '#6c6973', line: '#ebe8e1',
  paper: '#f8f6f1', card: '#ffffff', wash: '#f2efe8',
  ok: '#1f7a4d', warn: '#9a6a12', bad: '#b42318',
  brand: '#0a5c42', brandSoft: '#ecf2f0', brandDeep: '#063324',
  gold: '#e3a043', goldSoft: '#fbefdc', forest: '#08402f',
  okSoft: '#e7f4ec', warnSoft: '#fbf1dc', badSoft: '#fbe4e2', badWash: '#fcefee',
}

// تجوال: عائلة لكل وزن (أندرويد لا يختار الوزن من fontWeight وحده)
export const FONTS = { 300: 'Tajawal_300Light', 400: 'Tajawal_400Regular', 500: 'Tajawal_500Medium', 700: 'Tajawal_700Bold', 800: 'Tajawal_800ExtraBold', 900: 'Tajawal_900Black' }

export const shadow = Platform.select({
  web: { boxShadow: '0 1px 2px rgb(23 22 26 / .04), 0 8px 24px -12px rgb(23 22 26 / .12)' },
  default: { shadowColor: C.ink, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
})
