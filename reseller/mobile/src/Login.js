import Feather from '@expo/vector-icons/Feather'
import { getRandomValues } from 'expo-crypto'
import { useEffect, useRef, useState } from 'react'
import { BackHandler, Linking, Platform, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { phoneOf } from '../../src/lib/format'
import { Wordmark } from './Panel'
import { errText, rpc, sb } from './sb'
import { C } from './theme'
import { MerchantLogin } from './Merchant'
import { Btn, Card, Field, Input, Notice, Segmented, TextBtn, Txt, st } from './ui'

const hex = (n) => [...getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')
/** البريد التركيبي لحساب الهاتف (كما ينشئه reseller_phone_register) */
const phoneEmail = (local) => `ph964${local.slice(1)}@phone.invalid`

/** التطبيق يبدأ بالدخول: بائع (متجر باسمه) أو تاجر (محل في الرمادي). الصفحة التعريفية على الموقع فقط. */
export default function Login() {
  const [role, setRole] = useState(null)               // null: الاختيار | seller | merchant
  useEffect(() => {
    if (!role) return
    const h = BackHandler.addEventListener('hardwareBackPress', () => (setRole(null), true))
    return () => h.remove()
  }, [role])
  return role ? <Auth role={role} onBack={() => setRole(null)} /> : <RolePick onPick={setRole} />
}

function RolePick({ onPick }) {
  const insets = useSafeAreaInsets()
  const card = (id, icon, title, text) => (
    <Pressable key={id} accessibilityRole="button" accessibilityLabel={title} onPress={() => onPick(id)}
      style={({ pressed }) => [st.card, st.row, { gap: 16, padding: 20, borderRadius: 24 }, pressed && { opacity: 0.85 }]}>
      <View style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.brandSoft }}>
        <Feather name={icon} size={26} color={C.brand} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt w={800} s={19} lh={28}>{title}</Txt>
        <Txt s={14} lh={22} c={C.ink2}>{text}</Txt>
      </View>
      <Feather name="chevron-left" size={22} color={C.mute} />
    </Pressable>
  )
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }}>
      <View style={{ alignItems: 'center' }}>
        <Wordmark size={88} />
        <Txt w={900} s={30} lh={44} center style={{ marginTop: 24 }}>أهلاً بك في <Txt w={900} s={30} c={C.brand}>رزق</Txt></Txt>
        <Txt s={16} lh={28} c={C.ink2} center style={{ marginTop: 8 }}>كيف تريد أن تدخل؟</Txt>
      </View>
      <View style={{ gap: 14, marginTop: 32 }}>
        {card('seller', 'shopping-bag', 'أنا بائع', 'متجر باسمك فيه بضاعة جاهزة. تنشر وتبيع، ونحن نجهّز ونوصّل.')}
        {card('merchant', 'home', 'أنا تاجر', 'صاحب محل في الرمادي؟ اعرض بضاعتك على بائعي رزق.')}
      </View>
      <TextBtn title="تعرّف على رزق" c={C.brand} onPress={() => Linking.openURL('https://app.razq.store')} style={{ alignSelf: 'center', marginTop: 28 }} />
    </ScrollView>
  )
}

// ---------------------------------------------------------------------
// الدخول: البائع برقم الهاتف أو تيليغرام، والتاجر برقم الهاتف
// ---------------------------------------------------------------------
// آيفون بلا تيليغرام: دخول بطرف ثالث يُلزم Apple بإضافة «الدخول بـ Apple» (الإرشاد 4.8)
const TG = Platform.OS !== 'ios'
function Auth({ role, onBack }) {
  const insets = useSafeAreaInsets()
  const [how, setHow] = useState('phone')
  const seller = role === 'seller'
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <Wordmark size={44} />
        <TextBtn title="رجوع" c={C.mute} onPress={onBack} />
      </View>
      <Txt w={900} s={28} lh={40} style={{ marginTop: 28 }}>{seller ? 'دخول البائع' : 'دخول التاجر'}</Txt>
      <Txt s={15} c={C.ink2} style={{ marginTop: 6 }}>{seller ? (TG ? 'ادخل برقم هاتفك أو بتيليغرام، أو أنشئ متجرك مجاناً.' : 'ادخل برقم هاتفك، أو أنشئ متجرك مجاناً.') : 'ادخل برقم هاتفك، أو اطلب الانضمام.'}</Txt>
      {seller ? <>
        {TG && <Segmented style={{ marginTop: 24 }} value={how} onChange={setHow} items={[['phone', 'رقم الهاتف'], ['telegram', 'تيليغرام']]} />}
        <View style={{ marginTop: 28 }}>{TG && how === 'telegram' ? <TelegramLogin /> : <PhoneLogin initial="in" />}</View>
      </> : <View style={{ marginTop: 28 }}><MerchantLogin initial="in" /></View>}
    </ScrollView>
  )
}

function PhoneLogin({ initial = 'new' }) {
  const [mode, setMode] = useState(initial)              // in | new
  const [f, setF] = useState({ phone: '', password: '', name: '' })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (p) => { setF({ ...f, ...p }); setErr(null) }

  const submit = async () => {
    const phone = phoneOf(f.phone)
    if (!phone) return setErr('أدخل رقم موبايل عراقي صحيح، مثل 07701234567')
    if (f.password.length < 8) return setErr('كلمة السر من 8 أحرف على الأقل')
    if (mode === 'new' && f.name.trim().length < 2) return setErr('اكتب اسمك')
    setBusy(true); setErr(null)
    try {
      if (mode === 'new') {
        const r = await rpc('reseller_phone_register', { p_phone: phone, p_password: f.password, p_name: f.name.trim() })
        if (r?.status === 'exists') { setMode('in'); return setErr(TG ? 'هذا الرقم مسجَّل. ادخل بكلمة السر، أو بتيليغرام إن كان مربوطاً.' : 'هذا الرقم مسجَّل. ادخل بكلمة السر.') }
      }
      const { error } = await sb.auth.signInWithPassword({ email: phoneEmail(phone), password: f.password })
      if (error) throw Object.assign(new Error(/invalid/i.test(error.message) ? 'رقم الهاتف أو كلمة السر غير صحيحة' : 'تعذّر الدخول، حاول مرة أخرى'), { code: 'P0001' })
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }

  return (
    <View style={{ gap: 20 }}>
      {err && <Notice tone="bad">{err}</Notice>}
      {mode === 'new' && <Field label="اسمك"><Input value={f.name} onChangeText={(v) => set({ name: v })} autoComplete="name" textContentType="name" maxLength={80} /></Field>}
      <Field label="رقم الموبايل">
        <Input value={f.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="07701234567" />
      </Field>
      <Field label="كلمة السر" hint={mode === 'new' ? '8 أحرف على الأقل. احفظها، فهي مفتاح متجرك.' : undefined}>
        <Input value={f.password} onChangeText={(v) => set({ password: v })} secureTextEntry autoComplete={mode === 'new' ? 'new-password' : 'current-password'}
          textContentType={mode === 'new' ? 'newPassword' : 'password'} onSubmitEditing={submit} />
      </Field>
      <Btn variant="ink" busy={busy} title={mode === 'new' ? 'إنشاء حسابي' : 'دخول'} onPress={submit} />
      <View style={[st.row, { justifyContent: 'center' }]}>
        <Txt c={C.ink2}>{mode === 'new' ? 'لديك حساب؟ ' : 'أول مرة هنا؟ '}</Txt>
        <TextBtn title={mode === 'new' ? 'ادخل' : 'أنشئ حساباً'} onPress={() => { setMode(mode === 'new' ? 'in' : 'new'); setErr(null) }} />
      </View>
      {mode === 'in' && <Txt s={13} c={C.mute} center>{TG ? 'نسيت كلمة السر؟ ادخل بتيليغرام إن كان مربوطاً، أو راسل الدعم.' : 'نسيت كلمة السر؟ راسل الدعم.'}</Txt>}
    </View>
  )
}

/** تيليغرام: يحجز رقماً، يفتح البوت، ويدخل وحده بعد ضغط الرقم الصحيح */
function TelegramLogin() {
  const [s, setS] = useState({ phase: 'starting' })     // starting | waiting | error
  const [note, setNote] = useState(null)
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])

  // ponytail: المحاولة في الذاكرة فقط؛ إن أغلق النظام التطبيق أثناء تيليغرام تبدأ محاولة جديدة
  const begin = async (why) => {
    setNote(why ?? null); setS({ phase: 'starting' })
    const secret = hex(32)
    try {
      const r = await rpc('reseller_login_start', { p_secret: secret })
      if (alive.current) setS({ phase: 'waiting', ...r, secret })
    } catch (e) { setS({ phase: 'error', text: errText(e) }) }
  }
  useEffect(() => { begin() }, [])

  useEffect(() => {
    if (s.phase !== 'waiting') return
    let stop = false, t
    const tick = async () => {
      try {
        const r = await rpc('reseller_login_finish', { p_nonce: s.nonce, p_secret: s.secret })
        if (stop) return
        if (r.status === 'ok') {
          const { error } = await sb.auth.signInWithPassword({ email: r.email, password: r.password })
          if (error) throw error
          await rpc('reseller_login_seal').catch(() => {})
          return
        }
        if (r.status === 'failed') return begin('الرقم الذي اخترته غير صحيح. حاول مرة أخرى.')
        if (r.status === 'expired') return begin('انتهت المهلة. حاول مرة أخرى.')
      } catch (e) { if (!stop) return setS({ phase: 'error', text: errText(e) }) }
      t = setTimeout(tick, 2000)
    }
    t = setTimeout(tick, 2000)
    return () => { stop = true; clearTimeout(t) }
  }, [s.phase, s.nonce])

  return (
    <View style={{ gap: 16 }}>
      {note && <Notice>{note}</Notice>}
      {s.phase === 'error' && <Notice tone="bad" title="تعذّر الاتصال">{s.text}</Notice>}
      {s.phase === 'waiting' ? (
        <>
          <Card style={{ padding: 24, alignItems: 'center' }}>
            <Txt w={700} s={12} c={C.mute}>تذكّر هذا الرقم</Txt>
            <Txt w={900} s={56} lh={68} accessibilityLabel={`الرقم ${s.number}`}>{s.number}</Txt>
          </Card>
          <Btn title="افتح تيليغرام" onPress={() => Linking.openURL(s.bot)} style={{ backgroundColor: '#229ed9' }} />
          <View style={{ gap: 4 }}>
            <Txt c={C.ink2} lh={28}>١. في تيليغرام اضغط «Start».</Txt>
            <Txt c={C.ink2} lh={28}>٢. ستظهر ثلاثة أرقام: اضغط {s.number}.</Txt>
            <Txt c={C.ink2} lh={28}>٣. ارجع إلى هنا، وستدخل وحدك.</Txt>
          </View>
        </>
      ) : <Btn variant="ink" busy={s.phase === 'starting'} title="إعادة المحاولة" onPress={() => begin()} />}
    </View>
  )
}
