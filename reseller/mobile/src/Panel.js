import Feather from '@expo/vector-icons/Feather'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, BackHandler, Image, Platform, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import logo from '../assets/razq-logo.png'
import Earnings from './Earnings'
import HomeTab from './HomeTab'
import Login from './Login'
import { MerchantPanel } from './Merchant'
import More from './More'
import Orders from './Orders'
import Products from './Products'
import Wizard from './Wizard'
import { errText, logoUrl, rpc, sb } from './sb'
import { C } from './theme'
import { Btn, StateScreen, TextBtn, Txt, initial, st } from './ui'

/** شعار رزق بلون العلامة (tintColor بدل قناع CSS على الويب) */
export const Wordmark = ({ size = 40, color = C.brand, style }) => (
  <Image source={logo} accessibilityLabel="رزق" resizeMode="contain" style={[{ height: size, width: Math.round((size * 299) / 640), tintColor: color }, style]} />
)

const TABS = [['home', 'الرئيسية', 'home'], ['products', 'المنتجات', 'grid'], ['orders', 'الطلبات', 'file-text'], ['money', 'أرباحي', 'credit-card'], ['more', 'المزيد', 'menu']]

export default function Panel() {
  const [auth, setAuth] = useState('loading')          // loading | out | in
  const [me, setMe] = useState(undefined)              // undefined: لم يُحمَّل، null: ليس مروّجاً
  const [merch, setMerch] = useState(null)              // حساب تاجر (إن لم يكن مروّجاً)
  const [err, setErr] = useState(null)
  const [toast, setToast] = useState(null)
  const [route, setRoute] = useState({ tab: 'home', sub: '' })
  const [rk, setRk] = useState(0)                      // يزيد مع السحب للتحديث فيعيد تحميل الشاشة
  const [pulling, setPulling] = useState(false)
  const timer = useRef(0)
  const insets = useSafeAreaInsets()

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setAuth(data.session ? 'in' : 'out'))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setAuth(s ? 'in' : 'out'))
    return () => data.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async () => {
    try { const r = await rpc('reseller_me'); setMerch(r ? null : await rpc('merchant_me')); setMe(r); setErr(null) } catch (e) {
      if (e?.code === 'PGRST301' || e?.code === 'PGRST303') await sb.auth.signOut({ scope: 'local' })     // جلسة لم تعد صالحة
      else setErr(errText(e))
    }
  }, [])
  useEffect(() => { if (auth === 'in') reload(); else setMe(undefined) }, [auth, reload])

  const flash = useCallback((text, action) => {
    setToast({ text, action })
    clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 7000)
  }, [])
  const go = useCallback((tab, sub = '') => setRoute({ tab, sub }), [])

  // زر الرجوع في أندرويد: من الصفحة الفرعية إلى التبويب، ومن أي تبويب إلى الرئيسية، ثم الخروج
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route.sub) return go(route.tab), true
      if (route.tab !== 'home') return go('home'), true
      return false
    })
    return () => h.remove()
  }, [route, go])

  const store = me?.store
  if (auth === 'loading' || (auth === 'in' && me === undefined && !err)) return <Splash />
  if (auth === 'out') return <Login />
  if (err) return <StateScreen title="تعذّر التحميل" text={err} action={<Btn variant="ink" title="إعادة المحاولة" onPress={reload} />} />
  if (!me && merch) return <MerchantPanel m={merch} reload={reload} />
  if (!me) return <StateScreen title="هذا الحساب ليس حساب متجر" text="ادخل برقم هاتفك أو بحساب تيليغرام الخاص بك." action={<Btn variant="ink" title="خروج" onPress={() => sb.auth.signOut()} />} />
  if (!store || store.status === 'draft') return <Wizard me={me} reload={reload} />

  const ctx = { me, store, reload, flash, go, sub: route.sub }
  const Screen = { products: Products, orders: Orders, money: Earnings, more: More }[route.tab] ?? HomeTab
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={[st.row, { gap: 12, paddingHorizontal: 20, paddingBottom: 12, paddingTop: insets.top + 16 }]}>
        <View style={{ width: 44, height: 44, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: store.theme_color }}>
          {store.logo_path ? <Image source={{ uri: logoUrl(store.logo_path) }} style={{ width: 44, height: 44 }} /> : <Txt w={900} s={19} c="#fff">{initial(store.name)}</Txt>}
        </View>
        <View style={{ flex: 1 }}>
          <Txt w={800} s={17} lh={24} numberOfLines={1}>{store.name}</Txt>
          <Txt s={12} c={C.mute} lh={18}>لوحة متجرك على <Txt w={800} s={12} c={C.brand}>رزق</Txt></Txt>
        </View>
        <TextBtn title="خروج" c={C.mute} s={13} onPress={() => sb.auth.signOut()} style={{ paddingHorizontal: 8 }} />
      </View>

      <ScrollView key={route.tab + route.sub} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 120 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={C.brand} colors={[C.brand]}
          onRefresh={async () => { setPulling(true); setRk((k) => k + 1); await reload(); setPulling(false) }} />}>
        {store.status === 'suspended' && (
          <View style={{ marginBottom: 20, borderRadius: 16, borderStartWidth: 4, borderStartColor: C.bad, backgroundColor: C.badWash, padding: 16 }}>
            <Txt><Txt w={700}>متجرك موقوف.</Txt> تواصل مع الإدارة. أرباحك محفوظة.</Txt>
          </View>
        )}
        <Screen key={rk} {...ctx} />
      </ScrollView>

      {toast && <Toast toast={toast} bottom={84 + insets.bottom} onDone={() => setToast(null)} />}
      <View accessibilityRole="tablist" style={{ position: 'absolute', start: 0, end: 0, bottom: 0, flexDirection: 'row', paddingHorizontal: 8, paddingTop: 6, paddingBottom: Math.max(10, insets.bottom),
        backgroundColor: 'rgba(255,255,255,.96)', borderTopWidth: 1, borderTopColor: C.line }}>
        {TABS.map(([id, label, icon]) => {
          const on = route.tab === id
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => go(id)}
              style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Feather name={icon} size={22} color={on ? C.ink : C.mute} />
              <Txt w={on ? 700 : 500} s={12} lh={18} c={on ? C.ink : C.mute}>{label}</Txt>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const Toast = ({ toast, bottom, onDone }) => (
  <View pointerEvents="box-none" style={{ position: 'absolute', start: 16, end: 16, bottom, zIndex: 40 }}>
    <View accessibilityLiveRegion="polite" style={[st.row, { gap: 12, borderRadius: 16, backgroundColor: C.ink, paddingHorizontal: 20, paddingVertical: 12 }]}>
      <Txt c="#fff" style={{ flex: 1 }}>{toast.text}</Txt>
      {toast.action && <TextBtn title={toast.action.label} c="#f3d27a" onPress={() => { toast.action.run(); onDone() }} />}
    </View>
  </View>
)

function Splash() {
  const a = useRef(new Animated.Value(0.5)).current
  useEffect(() => {
    const n = Platform.OS !== 'web'
    const l = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 1, duration: 800, useNativeDriver: n }), Animated.timing(a, { toValue: 0.5, duration: 800, useNativeDriver: n })]))
    l.start(); return () => l.stop()
  }, [a])
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.paper }}><Animated.View style={{ opacity: a }}><Wordmark size={72} /></Animated.View></View>
}
