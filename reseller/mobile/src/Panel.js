import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, BackHandler, Image, Platform, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import logo from '../assets/razq-logo.png'
import Earnings from './Earnings'
import HomeTab from './HomeTab'
import Login from './Login'
import { MerchantPanel } from './Merchant'
import More from './More'
import Orders from './Orders'
import Products from './Products'
import Shell from './Shell'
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
    <Shell title={store.name} subtitle="لوحة متجرك على رزق" tabs={TABS} tab={route.tab} onTab={go} scrollKey={route.tab + route.sub}
      onRefresh={async () => { setRk((k) => k + 1); await reload() }} onDelete={() => go('more', 'delete')}
      avatar={
        <View style={{ width: 44, height: 44, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: store.theme_color }}>
          {store.logo_path ? <Image source={{ uri: logoUrl(store.logo_path) }} style={{ width: 44, height: 44 }} /> : <Txt w={900} s={19} c="#fff">{initial(store.name)}</Txt>}
        </View>
      }
      menu={[
        ...TABS.slice(0, 4).map(([id, label, icon]) => [icon, label, () => go(id)]),
        ['settings', 'الإعدادات', () => go('more', 'settings')],
        ['package', 'منتجاتي الخاصة', () => go('products', 'own')],
        ['plus-circle', 'طلب توفير منتج', () => go('more', 'requests')],
      ]}
      overlay={toast && <Toast toast={toast} bottom={84 + insets.bottom} onDone={() => setToast(null)} />}>
      {store.status === 'suspended' && (
        <View style={{ borderRadius: 16, borderStartWidth: 4, borderStartColor: C.bad, backgroundColor: C.badWash, padding: 16 }}>
          <Txt><Txt w={700}>متجرك موقوف.</Txt> تواصل مع الإدارة. أرباحك محفوظة.</Txt>
        </View>
      )}
      <Screen key={rk} {...ctx} />
    </Shell>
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
