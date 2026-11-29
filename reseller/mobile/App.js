import { Tajawal_300Light, Tajawal_400Regular, Tajawal_500Medium, Tajawal_700Bold, Tajawal_800ExtraBold, Tajawal_900Black, useFonts } from '@expo-google-fonts/tajawal'
import { StatusBar } from 'expo-status-bar'
import { I18nManager, Platform, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import Panel from './src/Panel'
import { C } from './src/theme'

// عربي من اليمين لليسار دائماً. في البناء الأصلي يضبطه إعداد expo-localization (forcesRTL)، وهنا لـ Expo Go والويب
if (Platform.OS === 'web') document.documentElement.dir = 'rtl'
else if (!I18nManager.isRTL) { I18nManager.allowRTL(true); I18nManager.forceRTL(true) }

export default function App() {
  const [ready] = useFonts({ Tajawal_300Light, Tajawal_400Regular, Tajawal_500Medium, Tajawal_700Bold, Tajawal_800ExtraBold, Tajawal_900Black })
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {ready ? <Panel /> : <View style={{ flex: 1, backgroundColor: C.paper }} />}
    </SafeAreaProvider>
  )
}
