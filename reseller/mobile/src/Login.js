import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { getRandomValues } from 'expo-crypto'
import { useEffect, useRef, useState } from 'react'
import { BackHandler, Image, Linking, Platform, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { num, phoneOf } from '../../src/lib/format'
import { Wordmark } from './Panel'
import { errText, rpc, sb } from './sb'
import { C } from './theme'
import { MerchantLogin } from './Merchant'
import { Btn, Card, Field, Input, Notice, Segmented, TextBtn, Txt, st } from './ui'

const hex = (n) => [...getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')
/** البريد التركيبي لحساب الهاتف (كما ينشئه reseller_phone_register) */
const phoneEmail = (local) => `ph964${local.slice(1)}@phone.invalid`
const count = (n, [one, two, few, many]) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${num(n)} ${few}` : `${num(n)} ${many}`)

export default function Login() {
  const [entry, setEntry] = useState(null)              // null: الترحيب | new | in
  useEffect(() => {
    if (!entry) return
    const h = BackHandler.addEventListener('hardwareBackPress', () => (setEntry(null), true))
    return () => h.remove()
  }, [entry])
  return entry ? <Auth entry={entry} onBack={() => setEntry(null)} /> : <Welcome onStart={setEntry} />
}

// ---------------------------------------------------------------------
// الترحيب: ما في واجهة القصة على الويب، مختصراً لشاشة الهاتف
// ---------------------------------------------------------------------
function useZones() {
  const [zones, setZones] = useState([])
  useEffect(() => {
    sb.from('delivery_zones').select('name, fee').eq('is_active', true).not('zad_zone_id', 'is', null).gt('fee', 0).then(({ data }) => {
      const pool = (data ?? []).filter((z) => !/زاد/.test(z.name)).sort(() => Math.random() - 0.5)
      const out = []
      while (pool.length) { const i = pool.findIndex((z) => z.fee !== out.at(-1)?.fee); out.push(pool.splice(i < 0 ? 0 : i, 1)[0]) }
      setZones(out)
    })
  }, [])
  return zones
}

function Welcome({ onStart }) {
  const insets = useSafeAreaInsets()
  const zones = useZones()
  const [shots, setShots] = useState([])
  useEffect(() => { rpc('reseller_showcase').then((r) => setShots(r ?? [])).catch(() => {}) }, [])
  const flow = [
    ['الزبون يطلب من متجرك', 'يختار من رابطك ويطلب، والدفع عند الاستلام.'],
    ['نجهّز الطلب', 'نجمع القطع ونغلّفها ونتحقق منها قبل الخروج.'],
    ['نوصّله إلى بابه', zones.length ? `إلى ${num(zones.length)} منطقة، والأجرة على الزبون حسب منطقته.` : 'إلى باب الزبون، وأجرة التوصيل عليه.'],
    ['ربحك في رصيدك', 'بعد التسليم بأيام قليلة يصبح متاحاً، ويُحوَّل إلى زين كاش أو كي كارد.'],
  ]
  const scroll = useRef(null), halalY = useRef(0)

  return (
    <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }}>
      <View style={{ alignItems: 'center', paddingHorizontal: 24 }}>
        <Wordmark size={96} />
        <View style={[st.row, { flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 28 }]}>
          <View style={{ borderRadius: 999, backgroundColor: C.goldSoft, paddingHorizontal: 14, paddingVertical: 6 }}><Txt w={700} s={13} c="#7d5210">مجاني بالكامل · بلا رأس مال</Txt></View>
          <Pressable onPress={() => scroll.current?.scrollTo({ y: halalY.current - 24 })} style={{ borderRadius: 999, backgroundColor: C.brandSoft, paddingHorizontal: 14, paddingVertical: 6 }}>
            <Txt w={700} s={13} c={C.brand}>متوافق مع الشريعة</Txt>
          </Pressable>
        </View>
        <Txt w={900} s={38} lh={52} center style={{ marginTop: 16 }}>رزقك يبدأ من <Txt w={900} s={38} c={C.brand}>هاتفك</Txt></Txt>
        <Txt w={300} s={16.5} lh={30} c={C.ink2} center style={{ marginTop: 12, maxWidth: 340 }}>متجر إلكتروني باسمك، فيه بضاعة جاهزة. أنت تنشر وتبيع، ونحن نجهّز ونوصّل، والربح لك.</Txt>
        <Btn title="ابدأ متجرك مجاناً" onPress={() => onStart('new')} style={{ marginTop: 24, alignSelf: 'stretch' }} />
        {/* ponytail: نص ثابت؛ احذفه حين يُفتح reseller_orders_enabled */}
        <Txt w={700} s={13} c={C.brand} center style={{ marginTop: 12 }}>نفتح استقبال الطلبات قريباً إن شاء الله. جهّز متجرك من الآن.</Txt>
        {zones.length > 0 && <Txt w={500} s={13} c={C.ink2} center style={{ marginTop: 8 }}><Txt w={800} s={13}>{num(zones.length)}</Txt> منطقة توصيل، وأجرة كل منطقة معروفة مسبقاً</Txt>}
        <View style={[st.row, { marginTop: 4 }]}><Txt c={C.ink2}>لديك متجر؟ </Txt><TextBtn title="دخول" onPress={() => onStart('in')} /></View>
      </View>

      {shots.length >= 4 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 24, paddingVertical: 24 }}>
          {shots.map((s, i) => <Image key={i} source={{ uri: s.image_url }} style={{ width: 112, height: 112, borderRadius: 22, backgroundColor: C.card }} />)}
        </ScrollView>
      )}

      <View style={{ paddingHorizontal: 24, gap: 40, marginTop: 24 }}>
        <View>
          <Txt w={700} s={12} c={C.brand}>كيف نعمل؟</Txt>
          <Txt w={900} s={28} lh={40} style={{ marginTop: 8 }}>البضاعة علينا، والربح لك</Txt>
          <Txt w={300} s={17} lh={32} c={C.ink2} style={{ marginTop: 12 }}>نحن مجموعة من التجار في بضائع مختلفة: عطور، وعناية، وأدوات حلاقة، ومستلزمات منزلية. خصّصنا جزءاً من بضاعتنا بسعر الجملة لأصحاب الصفحات. وفّرنا نحن البضاعة والتجهيز والتوصيل، ولكم الأرباح.</Txt>
        </View>

        <View style={{ borderRadius: 28, backgroundColor: C.ink, padding: 24 }}>
          <Txt w={700} s={12} c={C.gold}>بعد أن يطلب زبونك</Txt>
          <Txt w={900} s={28} lh={40} c="#fff" style={{ marginTop: 6 }}>نحن نكمل الباقي</Txt>
          <View style={{ marginTop: 20, gap: 12 }}>
            {flow.map(([a, b], j) => (
              <View key={a} style={[st.row, { alignItems: 'flex-start', gap: 14 }]}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}><Txt w={900} s={12} lh={16}>{j + 1}</Txt></View>
                <View style={{ flex: 1, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.06)', paddingHorizontal: 16, paddingVertical: 12 }}>
                  <Txt w={800} s={17} c="#fff">{a}</Txt>
                  <Txt s={14} lh={24} c="rgba(255,255,255,.7)">{b}</Txt>
                </View>
              </View>
            ))}
          </View>
        </View>

        <ProfitExample zones={zones} />
        <View onLayout={(e) => { halalY.current = e.nativeEvent.layout.y }}><Halal /></View>

        <View>
          <Txt w={700} s={12} c={C.brand}>أين نوصّل؟</Txt>
          <Txt w={900} s={28} lh={40} style={{ marginTop: 8 }}>بدأنا من الرمادي</Txt>
          <Txt w={300} s={16} lh={30} c={C.ink2} style={{ marginTop: 8 }}>{zones.length ? `مناطق التوصيل: ${num(zones.length)} منطقة، والأجرة معروفة لكل منطقة.` : 'ونوسّع التوصيل إلى باقي المناطق إن شاء الله.'}</Txt>
          {zones.length > 0 && (
            <View style={[st.row, { flexWrap: 'wrap', gap: 8, marginTop: 14 }]}>
              {zones.slice(0, 18).map((z) => <View key={z.name} style={{ borderRadius: 999, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 6 }}><Txt s={13} c={C.ink2}>{z.name}</Txt></View>)}
            </View>
          )}
        </View>

        <View style={{ gap: 12 }}>
          <Btn title="ابدأ متجرك مجاناً" onPress={() => onStart('new')} />
          <Btn variant="quiet" title="لديك متجر؟ دخول" onPress={() => onStart('in')} />
        </View>
        <Txt s={13} c={C.mute} center><Txt w={800} s={13} c={C.brand}>رزق</Txt> · razq.store</Txt>
      </View>
    </ScrollView>
  )
}

function ProfitExample({ zones }) {
  const [n, setN] = useState(4)
  const [k, setK] = useState(0)
  const base = 10000, profit = 2500
  const zone = zones.length ? zones[k % zones.length] : null
  useEffect(() => {
    if (zones.length < 2) return
    const t = setInterval(() => setK((x) => x + 1), 2600)
    return () => clearInterval(t)
  }, [zones.length])
  const row = (a, b, c = '#fff') => <View style={[st.row, { justifyContent: 'space-between', gap: 12 }]}><Txt s={16} c="rgba(255,255,255,.75)" style={{ flexShrink: 1 }} numberOfLines={1}>{a}</Txt><Txt w={700} s={16} c={c}>{b}</Txt></View>
  const iq = (v) => `${num(v)} د.ع`
  return (
    <View style={{ borderRadius: 28, backgroundColor: C.forest, padding: 24 }}>
      <Txt w={700} s={13} c="rgba(255,255,255,.6)">مثال حسابي</Txt>
      <View style={{ marginTop: 14, gap: 10 }}>
        {row('سعر المنتج عندنا', iq(base))}
        {row('تضيف ربحك', `+ ${iq(profit)}`, C.gold)}
        {zone && row(`توصيل ${zone.name}`, `+ ${iq(zone.fee)}`)}
        <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,.15)' }} />
        {row('يدفعه الزبون عند الاستلام', iq(base + profit + (zone?.fee ?? 0)))}
      </View>
      {zone && <Txt s={13} lh={22} c="rgba(255,255,255,.6)" style={{ marginTop: 10 }}>أجرة التوصيل يدفعها الزبون حسب منطقته، ولا تُنقص شيئاً من ربحك.</Txt>}
      <View style={{ marginTop: 20, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.08)', padding: 16 }}>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Txt s={15} c="#fff">لو بعت يومياً</Txt>
          <View style={[st.row, { gap: 8 }]}>
            <Pressable accessibilityLabel="أقل" onPress={() => setN(Math.max(1, n - 1))} style={pm}><Txt w={700} s={20} c="#fff">−</Txt></Pressable>
            <Txt w={800} s={17} c="#fff" style={{ minWidth: 74, textAlign: 'center' }}>{count(n, ['قطعة واحدة', 'قطعتان', 'قطع', 'قطعة'])}</Txt>
            <Pressable accessibilityLabel="أكثر" onPress={() => setN(Math.min(20, n + 1))} style={pm}><Txt w={700} s={20} c="#fff">+</Txt></Pressable>
          </View>
        </View>
        <View style={[st.row, { marginTop: 14 }]}>
          <View style={{ flex: 1 }}><Txt s={12} c="rgba(255,255,255,.6)">ربحك في اليوم</Txt><Txt w={900} s={22} c="#fff">{iq(n * profit)}</Txt></View>
          <View style={{ flex: 1 }}><Txt s={12} c="rgba(255,255,255,.6)">في الشهر تقريباً</Txt><Txt w={900} s={22} c={C.gold}>{iq(n * profit * 30)}</Txt></View>
        </View>
      </View>
      <Txt s={12.5} lh={22} c="rgba(255,255,255,.55)" style={{ marginTop: 12 }}>مثال للتوضيح فقط. ربحك الفعلي يحدّده ما تبيعه والربح الذي تضعه أنت.</Txt>
    </View>
  )
}
const pm = { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.12)', alignItems: 'center', justifyContent: 'center' }

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function Halal() {
  const player = useAudioPlayer(require('../assets/fiqh-opinion.m4a'))
  const s = useAudioPlayerStatus(player)
  const len = s.duration || 32
  const toggle = () => {
    if (s.playing) return player.pause()
    if (s.didJustFinish || s.currentTime >= len - 0.2) player.seekTo(0)
    player.play()
  }
  return (
    <View style={{ borderRadius: 28, backgroundColor: C.brandSoft, padding: 24 }}>
      <Txt w={700} s={12} c={C.brand}>متوافق مع الشريعة الإسلامية</Txt>
      <Txt w={900} s={26} lh={36} style={{ marginTop: 10 }}>ربحٌ حلال، بطريقة واضحة</Txt>
      <Txt w={300} s={16} lh={30} c={C.ink2} style={{ marginTop: 10 }}>نحرص أن تكون كل معاملة في رزق متوافقة مع أحكام الشريعة الإسلامية، ونعتمد في طريقة عملنا على رأي فقهي يجيزها. استمع إليه بنفسك:</Txt>
      <Card style={[st.row, { marginTop: 18, gap: 14, padding: 12, borderRadius: 16 }]}>
        <Btn title={s.playing ? 'إيقاف' : 'استمع'} onPress={toggle} small style={{ paddingHorizontal: 20 }} />
        <View style={{ flex: 1 }}>
          <Txt w={700} s={14}>الرأي الفقهي الذي نعتمده</Txt>
          <View style={[st.row, { gap: 10, marginTop: 6 }]}>
            <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: C.line, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, (s.currentTime / len) * 100)}%`, height: 4, backgroundColor: C.brand }} />
            </View>
            <Txt w={500} s={12} c={C.mute}>{mmss(s.playing || s.currentTime ? s.currentTime : len)}</Txt>
          </View>
        </View>
      </Card>
    </View>
  )
}

// ---------------------------------------------------------------------
// الدخول: رقم الهاتف وكلمة السر، أو تيليغرام
// ---------------------------------------------------------------------
// آيفون بلا تيليغرام: دخول بطرف ثالث يُلزم Apple بإضافة «الدخول بـ Apple» (الإرشاد 4.8)
const TG = Platform.OS !== 'ios'
function Auth({ entry, onBack }) {
  const insets = useSafeAreaInsets()
  const [how, setHow] = useState('phone')
  const [merchant, setMerchant] = useState(false)
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
      <View style={[st.row, { justifyContent: 'space-between' }]}>
        <Wordmark size={44} />
        <TextBtn title="رجوع" c={C.mute} onPress={onBack} />
      </View>
      <Txt w={900} s={28} lh={40} style={{ marginTop: 28 }}>{entry === 'in' ? 'أهلاً بعودتك' : 'ابدأ متجرك الآن'}</Txt>
      <Txt s={15} c={C.ink2} style={{ marginTop: 6 }}>{entry === 'in' ? (TG ? 'ادخل برقم هاتفك أو بتيليغرام.' : 'ادخل برقم هاتفك وكلمة السر.') : 'دقيقتان، ومجاناً.'}</Txt>
      {TG && <Segmented style={{ marginTop: 24 }} value={how} onChange={setHow} items={[['phone', 'رقم الهاتف'], ['telegram', 'تيليغرام']]} />}
      <View style={{ marginTop: 28 }}>{TG && how === 'telegram' ? <TelegramLogin /> : <PhoneLogin initial={entry} />}</View>
      <View style={{ marginTop: 40, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 28 }}>
        <Txt w={900} s={22} lh={34}>صاحب محل في الرمادي؟</Txt>
        {merchant ? <View style={{ marginTop: 16 }}><MerchantLogin /></View> : <Btn variant="outline" title="أنا تاجر: اعرض بضاعتي على رزق" style={{ marginTop: 16 }} onPress={() => setMerchant(true)} />}
      </View>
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
