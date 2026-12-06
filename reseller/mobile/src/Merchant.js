import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, Pressable, RefreshControl, ScrollView, Switch, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { iqd, latin, phoneOf } from '../../src/lib/format'
import { AccountForm, METHOD } from './Earnings'
import { pickSquare } from './image'
import { DeleteAccount } from './More'
import { errText, rpc, sb } from './sb'
import { C } from './theme'
import { Badge, Btn, Card, Chip, Field, Input, Notice, Segmented, Sheet, Skeletons, StateScreen, TextBtn, Txt, st } from './ui'

// تجّار الرمادي (نفس منطق Merchant.jsx على الويب): بضاعة التاجر يبيعها المروّجون، يسلّمها لمحل الرفاعي، وعمولة ثابتة لكل طلب.
const mcEmail = (local) => `mc964${local.slice(1)}@phone.invalid`
const imgUrl = (path) => sb.storage.from('merchant-products').getPublicUrl(path).data.publicUrl
const toInt = (s) => Math.round(+latin(s).replace(/\D/g, '')) || 0
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` }
const Sep = () => <View style={{ height: 1, backgroundColor: C.line }} />

/** دخول التاجر أو طلب انضمامه */
export function MerchantLogin() {
  const [mode, setMode] = useState('new')
  const [f, setF] = useState({ phone: '', password: '', name: '', shop: '', zone: null, address: '' })
  const [zones, setZones] = useState([])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (p) => { setF({ ...f, ...p }); setErr(null) }
  useEffect(() => { rpc('merchant_zones').then(setZones).catch(() => {}) }, [])

  const submit = async () => {
    const phone = phoneOf(f.phone)
    if (!phone) return setErr('أدخل رقم موبايل عراقي صحيح، مثل 07701234567')
    if (f.password.length < 8) return setErr('كلمة السر من 8 أحرف على الأقل')
    if (mode === 'new' && (f.name.trim().length < 2 || f.shop.trim().length < 2)) return setErr('اكتب اسمك واسم محلك')
    if (mode === 'new' && !f.zone) return setErr('اختر منطقة محلك')
    setBusy(true); setErr(null)
    try {
      if (mode === 'new') {
        const r = await rpc('merchant_phone_register', { p_phone: phone, p_password: f.password, p_name: f.name.trim(), p_shop: f.shop.trim(), p_zone_id: f.zone, p_address: f.address.trim() })
        if (r?.status === 'exists') { setMode('in'); return setErr('هذا الرقم مسجَّل كتاجر. ادخل بكلمة السر.') }
      }
      const { error } = await sb.auth.signInWithPassword({ email: mcEmail(phone), password: f.password })
      if (error) throw Object.assign(new Error(/invalid/i.test(error.message) ? 'رقم الهاتف أو كلمة السر غير صحيحة' : 'تعذّر الدخول، حاول مرة أخرى'), { code: 'P0001' })
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }

  return (
    <View style={{ gap: 20 }}>
      <Txt lh={28} c={C.ink2}>اعرض بضاعة محلك على مروّجي رزق. بعد كل طلب تسلّم القطعة لمحل الرفاعي ونحن نوصلها. عمولتنا مبلغ ثابت على كل طلب، والباقي لك. <Txt w={700}>حالياً في الرمادي فقط.</Txt></Txt>
      {err && <Notice tone="bad">{err}</Notice>}
      {mode === 'new' && <>
        <Field label="اسمك"><Input value={f.name} onChangeText={(v) => set({ name: v })} maxLength={80} autoComplete="name" /></Field>
        <Field label="اسم المحل"><Input value={f.shop} onChangeText={(v) => set({ shop: v })} maxLength={80} /></Field>
        <Field label="منطقة المحل">
          <View style={[st.row, { flexWrap: 'wrap', gap: 8 }]}>{zones.map((z) => <Chip key={z.id} on={f.zone === z.id} label={z.name} onPress={() => set({ zone: z.id })} />)}</View>
        </Field>
        <Field label="عنوان المحل"><Input value={f.address} onChangeText={(v) => set({ address: v })} maxLength={200} /></Field>
      </>}
      <Field label="رقم الموبايل"><Input value={f.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" autoComplete="tel" placeholder="07701234567" style={{ textAlign: 'right' }} /></Field>
      <Field label="كلمة السر" hint={mode === 'new' ? '8 أحرف على الأقل.' : undefined}>
        <Input value={f.password} onChangeText={(v) => set({ password: v })} secureTextEntry autoComplete={mode === 'new' ? 'new-password' : 'current-password'} />
      </Field>
      <Btn variant="ink" busy={busy} title={mode === 'new' ? 'أرسل طلب الانضمام' : 'دخول التاجر'} onPress={submit} />
      <View style={[st.row, { justifyContent: 'center', gap: 6 }]}>
        <Txt c={C.ink2}>{mode === 'new' ? 'سجّلت من قبل؟' : 'تاجر جديد؟'}</Txt>
        <TextBtn title={mode === 'new' ? 'ادخل' : 'اطلب الانضمام'} onPress={() => { setMode(mode === 'new' ? 'in' : 'new'); setErr(null) }} />
      </View>
    </View>
  )
}

/** لوحة التاجر: بضاعتي، المبيعات، أرباحي */
export function MerchantPanel({ m, reload }) {
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState('goods')
  const [rk, setRk] = useState(0)
  const [pulling, setPulling] = useState(false)
  const [toast, setToast] = useState(null)
  const timer = useRef(0)
  const flash = useCallback((text) => { setToast(text); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 5000) }, [])
  const [del, setDel] = useState(false)
  const delSheet = del && <Sheet title="حذف الحساب" onClose={() => setDel(false)}><DeleteAccount /></Sheet>
  const out = <View style={{ gap: 8 }}><Btn variant="ink" title="خروج" onPress={() => sb.auth.signOut()} /><TextBtn title="حذف الحساب" c={C.mute} s={14} onPress={() => setDel(true)} style={{ alignSelf: 'center' }} />{delSheet}</View>
  if (m.status === 'pending') return <StateScreen title="طلبك قيد المراجعة" text={`أهلاً ${m.name}. نراجع طلب «${m.shop_name}» ونخبرك قريباً. ادخل لاحقاً بنفس الرقم وكلمة السر.`} action={out} />
  if (m.status === 'rejected') return <StateScreen title="لم يُقبل طلبك" text={m.reason || 'تواصل مع الإدارة للتفاصيل.'} action={out} />
  const Screen = { goods: Goods, sales: Sales, money: Money }[tab]
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={[st.row, { gap: 12, paddingHorizontal: 20, paddingBottom: 12, paddingTop: insets.top + 16 }]}>
        <View style={{ flex: 1 }}>
          <Txt w={800} s={17} lh={24} numberOfLines={1}>{m.shop_name}</Txt>
          <Txt s={12} c={C.mute} lh={18}>لوحة التاجر على <Txt w={800} s={12} c={C.brand}>رزق</Txt> · {m.zone}</Txt>
        </View>
        <TextBtn title="حذف الحساب" c={C.mute} s={13} onPress={() => setDel(true)} />
        <TextBtn title="خروج" c={C.mute} s={13} onPress={() => sb.auth.signOut()} style={{ paddingHorizontal: 8 }} />
      </View>
      {delSheet}
      <Segmented style={{ marginHorizontal: 20 }} value={tab} onChange={setTab} items={[['goods', 'بضاعتي'], ['sales', 'المبيعات'], ['money', 'أرباحي']]} />
      <ScrollView key={tab} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 60 + insets.bottom, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={C.brand} colors={[C.brand]} onRefresh={async () => { setPulling(true); setRk((k) => k + 1); await reload(); setPulling(false) }} />}>
        {m.status === 'suspended' && <Notice tone="bad" title="حسابك موقوف">بضاعتك مخفية وأرباحك محفوظة. تواصل مع الإدارة.</Notice>}
        {!m.enabled && <Notice>عرض بضاعة التجار متوقف مؤقتاً من الإدارة.</Notice>}
        <Screen key={rk} m={m} reload={reload} flash={flash} />
      </ScrollView>
      {toast && (
        <View pointerEvents="none" style={{ position: 'absolute', start: 16, end: 16, bottom: 24 + insets.bottom, borderRadius: 16, backgroundColor: C.ink, paddingHorizontal: 20, paddingVertical: 12 }}>
          <Txt c="#fff">{toast}</Txt>
        </View>
      )}
    </View>
  )
}

const PST = { pending: ['بانتظار المراجعة', 'warn'], approved: ['مقبول', 'ok'], rejected: ['مرفوض', 'bad'] }

function Goods({ m, flash }) {
  const [rows, setRows] = useState(null)
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => rpc('merchant_products_list').then(setRows).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])
  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <Skeletons n={2} />
  return (
    <View style={{ gap: 16 }}>
      <Txt lh={28} c={C.ink2}>أضف قطعك بسعرك. نراجع كل قطعة قبل ظهورها للمروّجين. عند كل طلب يظهر في «المبيعات» ويتصل بك محل الرفاعي، فتسلّمه القطعة. عمولة رزق <Txt w={700}>{iqd(m.fee)}</Txt> على كل طلب.</Txt>
      <Btn variant="ink" title="إضافة قطعة" onPress={() => setEdit({})} />
      {rows.length === 0 ? <Txt c={C.mute} center style={{ paddingVertical: 40 }}>لم تضف بضاعة بعد.</Txt> : (
        <Card style={{ paddingHorizontal: 16 }}>
          {rows.map((p, i) => (
            <View key={p.id}>{i > 0 && <Sep />}
              <Pressable onPress={() => setEdit(p)} style={[st.row, { gap: 14, paddingVertical: 14 }]}>
                <Image source={{ uri: imgUrl(p.image_path) }} style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: C.wash, opacity: p.is_live ? 1 : 0.5 }} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt w={500} numberOfLines={2}>{p.name}</Txt>
                  <Txt w={800}>{iqd(p.price)} <Txt s={13} c={C.mute}>· الكمية {p.qty} · بيع {p.sold}</Txt></Txt>
                  <View style={[st.row, { gap: 6, flexWrap: 'wrap' }]}><Badge tone={PST[p.status][1]}>{PST[p.status][0]}</Badge>{p.is_live ? <Badge tone="brand">معروض</Badge> : !p.is_available && <Badge>غير متوفر</Badge>}</View>
                  {p.status === 'rejected' && p.reason ? <Txt s={13} c={C.bad}>{p.reason}</Txt> : null}
                </View>
              </Pressable>
            </View>
          ))}
        </Card>
      )}
      {edit && <GoodSheet p={edit} min={m.min_price} onClose={() => setEdit(null)} onDone={(msg) => { setEdit(null); flash(msg); load() }} />}
    </View>
  )
}

function GoodSheet({ p, min, onClose, onDone }) {
  const [f, setF] = useState({ name: p.name ?? '', price: p.price ? String(p.price) : '', qty: String(p.qty ?? 1), description: p.description ?? '', category_id: p.category_id ?? null, is_available: p.is_available ?? true })
  const [img, setImg] = useState(p.image_path ?? null)
  const [cats, setCats] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useEffect(() => { rpc('merchant_categories').then(setCats).catch(() => {}) }, [])
  const price = toInt(f.price)

  const upload = async () => {
    setErr(null)
    try {
      const bytes = await pickSquare(800)
      if (!bytes) return
      setBusy(true)
      const { data: u } = await sb.auth.getUser()
      const path = `${u.user.id}/${randomUUID().slice(0, 12)}.jpg`
      const { error } = await sb.storage.from('merchant-products').upload(path, bytes, { contentType: 'image/jpeg' })
      if (error) throw error
      setImg(path)
    } catch { setErr('تعذّر رفع الصورة. جرّب صورة أخرى.') } finally { setBusy(false) }
  }
  const save = async () => {
    setBusy(true); setErr(null)
    try {
      await rpc('merchant_product_save', { p: { ...(p.id ? { id: p.id } : {}), name: f.name.trim(), description: f.description.trim(), price, qty: toInt(f.qty),
        image_path: img ?? '', category_id: f.category_id, is_available: f.is_available } })
      if (p.image_path && p.image_path !== img) sb.storage.from('merchant-products').remove([p.image_path]).catch(() => {})
      onDone(p.id ? 'حُفظت القطعة' : 'أُرسلت القطعة للمراجعة')
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  return (
    <Sheet title={p.id ? 'تعديل قطعة' : 'قطعة جديدة'} onClose={onClose}>
      <View style={{ gap: 20 }}>
        {err && <Notice tone="bad">{err}</Notice>}
        <View style={[st.row, { gap: 16 }]}>
          <Pressable onPress={upload} disabled={busy} accessibilityLabel={img ? 'تغيير الصورة' : 'رفع صورة'}
            style={{ width: 96, height: 96, borderRadius: 16, overflow: 'hidden', backgroundColor: C.wash, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
            {img ? <Image source={{ uri: imgUrl(img) }} style={{ width: 96, height: 96 }} /> : <Txt w={700} s={13} c={C.mute}>صورة القطعة</Txt>}
          </Pressable>
          <Txt s={13} lh={22} c={C.mute} style={{ flex: 1 }}>صورة حقيقية للقطعة وحدها، بلا أشخاص. تُقصّ مربعاً تلقائياً.</Txt>
        </View>
        <Field label="اسم القطعة"><Input value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={120} /></Field>
        <View style={[st.row, { gap: 12, alignItems: 'flex-start' }]}>
          <Field label="سعرك (د.ع)" hint={`لا يقل عن ${iqd(min)}`} style={{ flex: 1 }}><Input value={f.price} onChangeText={(v) => setF({ ...f, price: v })} keyboardType="number-pad" style={{ fontSize: 18 }} /></Field>
          <Field label="الكمية عندك" style={{ flex: 1 }}><Input value={f.qty} onChangeText={(v) => setF({ ...f, qty: v })} keyboardType="number-pad" style={{ fontSize: 18 }} /></Field>
        </View>
        <Field label="القسم">
          <View style={[st.row, { flexWrap: 'wrap', gap: 8 }]}>{cats.map((c) => <Chip key={c.id} on={f.category_id === c.id} label={c.name} onPress={() => setF({ ...f, category_id: c.id })} />)}</View>
        </Field>
        <Field label="وصف قصير (اختياري)"><Input multiline value={f.description} onChangeText={(v) => setF({ ...f, description: v })} maxLength={1000} /></Field>
        <View style={[st.row, { justifyContent: 'space-between', borderRadius: 16, backgroundColor: C.wash, paddingHorizontal: 16, minHeight: 52 }]}>
          <Txt w={700}>متوفرة للبيع</Txt>
          <Switch value={f.is_available} onValueChange={(v) => setF({ ...f, is_available: v })} trackColor={{ true: C.ink }} />
        </View>
        {p.id ? <Txt s={13} lh={22} c={C.mute}>تغيير الاسم أو السعر أو الصورة أو الوصف أو القسم يعيد القطعة للمراجعة. الكمية والتوفر لا.</Txt> : null}
        <Btn variant="ink" busy={busy} disabled={!img || !f.category_id || f.name.trim().length < 2 || price < min} title={p.id ? 'حفظ' : 'أرسل للمراجعة'} onPress={save} />
      </View>
    </Sheet>
  )
}

const OST = { new: ['سلّمها لمحل الرفاعي', 'warn'], confirmed: ['قيد التوصيل', 'brand'], delivered: ['وصلت للزبون', 'ok'], cancelled: ['أُلغي', 'mute'] }

function Sales() {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { rpc('merchant_sales_list', { p_limit: 100 }).then(setRows).catch((e) => setErr(errText(e))) }, [])
  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <Skeletons n={2} />
  if (!rows.length) return <Txt c={C.mute} center lh={28} style={{ paddingVertical: 40 }}>لا مبيعات بعد. حين يطلب زبون قطعتك يظهر الطلب هنا ويتصل بك محل الرفاعي.</Txt>
  return rows.map((s) => {
    const [label, tone] = s.status === 'new' && s.handed ? ['استلمها المحل', 'brand'] : OST[s.status]
    return (
      <Card key={s.id} style={{ padding: 20, gap: 6 }}>
        <View style={[st.row, { justifyContent: 'space-between' }]}><Txt w={700}>طلب {s.order_number}</Txt><Badge tone={tone}>{label}</Badge></View>
        {s.items?.map((i, n) => <Txt key={n} c={C.ink2}>{i.name} × {i.qty}</Txt>)}
        <Txt s={13} c={C.mute}>{day(s.created_at)} · المبلغ {iqd(s.gross)} − عمولة {iqd(s.fee)} = <Txt w={700} s={13}>{iqd(s.net)}</Txt></Txt>
      </Card>
    )
  })
}

const PAY = { open: ['بانتظار التحويل', 'warn'], paid: ['تم التحويل', 'ok'], cancelled: ['ألغيتَه', 'mute'], rejected: ['رُفض', 'bad'] }

function Money({ m, reload, flash }) {
  const [b, setB] = useState(null)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const load = () => rpc('merchant_balance').then(setB).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])
  const act = async (fn, args, msg) => {
    setBusy(true)
    try { await rpc(fn, args); flash(msg); await load() } catch (e) { flash(errText(e)) } finally { setBusy(false) }
  }
  if (err) return <Notice tone="bad">{err}</Notice>
  if (!b) return <Skeletons n={2} h={140} />
  return (
    <View style={{ gap: 24 }}>
      <View>
        <View style={{ borderRadius: 24, backgroundColor: C.ink, padding: 24 }}>
          <Txt w={700} s={13} c="rgba(255,255,255,.6)">متاح للاستلام الآن</Txt>
          <Txt w={900} s={40} lh={48} c="#fff" style={{ marginTop: 8 }}>{iqd(b.available)}</Txt>
          {b.open_payout ? (
            <View style={[st.row, { justifyContent: 'space-between', gap: 12, marginTop: 24, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.1)', paddingHorizontal: 16, paddingVertical: 10 }]}>
              <Txt s={14} c="#fff" style={{ flex: 1 }}>طلبتَ استلام <Txt w={700} s={14} c="#fff">{iqd(b.open_payout.amount)}</Txt> · بانتظار التحويل</Txt>
              <TextBtn title="إلغاء" c="#fff" s={14} onPress={() => act('merchant_cancel_payout', { p_id: b.open_payout.id }, 'أُلغي الطلب')} />
            </View>
          ) : <Btn variant="white" title="اطلب استلام أرباحي" busy={busy} disabled={b.available <= 0} style={{ marginTop: 24 }}
                onPress={() => (m.pay_method ? act('merchant_request_payout', undefined, 'أُرسل طلب الاستلام') : setSheet(true))} />}
        </View>
        <Txt s={13} lh={24} c={C.mute} style={{ marginTop: 10 }}>يصير المبلغ متاحاً بعد {b.hold_days} أيام من وصول الطلب للزبون. التحويل يدوي من الإدارة.</Txt>
      </View>
      <View style={[st.row, { flexWrap: 'wrap', gap: 12 }]}>
        {[['طلبات لم تصل بعد', b.pending], ['في مهلة الاستحقاق', b.held], ['استلمتَه سابقاً', b.paid], ['عمولة رزق المدفوعة', b.fees]].map(([t, v]) => (
          <Card key={t} style={{ padding: 20, flexBasis: '47%', flexGrow: 1 }}><Txt s={13} c={C.mute}>{t}</Txt><Txt w={800} s={19} style={{ marginTop: 4 }}>{iqd(v)}</Txt></Card>
        ))}
      </View>
      <Card style={{ padding: 20 }}>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Txt w={800} s={16}>حساب الاستلام</Txt>
          <TextBtn s={14} title={m.pay_method ? 'تغيير' : 'إضافة'} onPress={() => setSheet(true)} />
        </View>
        <Txt style={{ marginTop: 4 }}>{m.pay_method ? `${METHOD[m.pay_method]} · ${m.pay_account} · ${m.pay_holder}` : 'لم تضف حساباً بعد.'}</Txt>
      </Card>
      {b.payouts.length > 0 && (
        <Card style={{ paddingHorizontal: 20 }}>
          {b.payouts.map((p, i) => (
            <View key={p.id} style={[st.row, { justifyContent: 'space-between', paddingVertical: 16 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
              <View><Txt w={700}>{iqd(p.amount)}</Txt><Txt s={13} c={C.mute}>{day(p.created_at)}{p.reference ? ` · مرجع ${p.reference}` : ''}</Txt></View>
              <Badge tone={PAY[p.status][1]}>{PAY[p.status][0]}</Badge>
            </View>
          ))}
        </Card>
      )}
      {sheet && (
        <Sheet title="أين تستلم أرباحك؟" onClose={() => setSheet(false)}>
          <AccountForm fn="merchant_save_account" holder={m.name} onSaved={async () => { setSheet(false); flash('حُفظ الحساب'); await reload(); load() }} />
        </Sheet>
      )}
    </View>
  )
}
