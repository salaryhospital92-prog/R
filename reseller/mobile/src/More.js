import { useEffect, useState } from 'react'
import { Image, Linking, Pressable, View } from 'react-native'
import { latin } from '../../src/lib/format'
import { pickSquare } from './image'
import { ask } from './Orders'
import { errText, logoUrl, q, rpc, sb } from './sb'
import { C } from './theme'
import { Badge, Btn, Card, Field, Input, Notice, Skeleton, TextBtn, Txt, initial, st } from './ui'

const RSTATUS = { new: ['جديد', 'brand'], reviewing: ['قيد الدراسة', 'warn'], available: ['توفّر', 'ok'], rejected: ['لا يتوفر', 'mute'] }
const SUPPORT = (process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP || '').replace(/\D/g, '')

export default function More({ sub, ...ctx }) {
  if (sub === 'settings') return <Sub title="الإعدادات" go={ctx.go}><Settings {...ctx} /></Sub>
  if (sub === 'requests') return <Sub title="طلب توفير منتج" go={ctx.go}><Requests {...ctx} /></Sub>
  if (sub === 'delete') return <Sub title="حذف الحساب" go={ctx.go}><DeleteAccount /></Sub>
  const item = (onPress, title, hint, i) => (
    <Pressable key={title} onPress={onPress} style={[st.row, { justifyContent: 'space-between', gap: 16, minHeight: 72, paddingVertical: 16 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
      <View style={{ flex: 1 }}><Txt w={700} s={16}>{title}</Txt><Txt s={13} c={C.mute}>{hint}</Txt></View>
      <Txt s={20} c={C.mute}>‹</Txt>
    </Pressable>
  )
  return (
    <Card style={{ paddingHorizontal: 20 }}>
      {[
        [() => ctx.go('more', 'settings'), 'الإعدادات', 'الاسم، الشعار، اللون، الأصناف، نسبة الربح'],
        [() => ctx.go('products', 'own'), 'منتجاتي الخاصة', 'أضف منتجات من عندك وحدّد أجرة توصيلها'],
        [() => ctx.go('more', 'requests'), 'طلب توفير منتج', 'تريد منتجاً غير موجود؟ اطلبه منّا'],
        ...(SUPPORT ? [[() => Linking.openURL(`https://wa.me/${SUPPORT}`), 'مساعدة', 'تواصل معنا عبر واتساب']] : []),
        [() => Linking.openURL(PRIVACY_URL), 'سياسة الخصوصية', 'ما نجمعه من بياناتك ولماذا'],
        [() => ctx.go('more', 'delete'), 'حذف الحساب', 'إيقاف متجرك وحذف بياناتك'],
      ].map(([f, t, h], i) => item(f, t, h, i))}
    </Card>
  )
}

export const PRIVACY_URL = 'https://app.razq.store/privacy.html'

/** حذف الحساب (شرط المتجرين): يوقف المتجر فوراً ويسجّل الطلب، والإدارة تصفّي الأرباح ثم تحذف البيانات */
export function DeleteAccount() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const go = () => ask('حذف حسابك نهائياً؟ يتوقف متجرك فوراً.', 'احذف حسابي', async () => {
    setBusy(true); setErr(null)
    try { await rpc('reseller_request_deletion'); await sb.auth.signOut() } catch (e) { setErr(errText(e)); setBusy(false) }
  })
  return (
    <View style={{ gap: 20 }}>
      <Txt lh={28} c={C.ink2}>عند حذف حسابك:</Txt>
      <View style={{ gap: 8 }}>
        <Txt lh={26} c={C.ink2}>• يتوقف متجرك فوراً ولا يظهر للزبائن.</Txt>
        <Txt lh={26} c={C.ink2}>• نحوّل لك أي أرباح مستحقة إلى حسابك المسجَّل أولاً.</Txt>
        <Txt lh={26} c={C.ink2}>• ثم نغلق حسابك فلا يمكن الدخول به، ونحذف شعارك وصور منتجاتك خلال 30 يوماً.</Txt>
        <Txt lh={26} c={C.ink2}>• نحتفظ بسجلات الطلبات والأرباح والتحويلات (ومعها رقم هاتفك وحساب الاستلام) لأنها سجلات مالية.</Txt>
      </View>
      {err && <Notice tone="bad">{err}</Notice>}
      <Btn variant="outline" color={C.bad} busy={busy} title="احذف حسابي" onPress={go} />
    </View>
  )
}

const Sub = ({ title, go, children }) => (
  <View>
    <View style={[st.row, { justifyContent: 'space-between', marginBottom: 24 }]}>
      <Txt w={900} s={22}>{title}</Txt>
      <TextBtn title="رجوع" c={C.mute} onPress={() => go('more')} />
    </View>
    {children}
  </View>
)

const COLORS = ['#0e6b57', '#1d4ed8', '#6d28d9', '#be185d', '#c2410c', '#0f766e', '#3730a3', '#92400e', '#17161a']

function Settings({ store, reload, flash }) {
  const locked = store.status === 'pending'               // أثناء المراجعة لا يتغيّر الاسم أو الشعار
  const [f, setF] = useState({ name: store.name, whatsapp: store.whatsapp ?? '', about: store.about ?? '', color: store.theme_color, pct: store.markup_type === 'percent' ? String(store.markup_value) : '' })
  const [cats, setCats] = useState(null)
  const [mine, setMine] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  useEffect(() => {
    rpc('reseller_category_list').then((a) => { setCats(a); setMine(new Set(a.filter((x) => x.selected).map((x) => x.id))) }).catch((e) => setErr(errText(e)))
  }, [])

  const pct = Math.round(+latin(f.pct))
  const doSave = async () => {
    setBusy(true); setErr(null)
    try {
      const p = { whatsapp: f.whatsapp.trim(), about: f.about.trim(), theme_color: f.color }
      if (!locked) p.name = f.name.trim()
      if (f.pct !== '' && !Number.isNaN(pct)) Object.assign(p, { markup_type: 'percent', markup_value: Math.min(1000, Math.max(0, pct)) })
      await rpc('reseller_save_store', { p }); await reload(); flash('حُفظت الإعدادات')
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  const save = () => (f.pct !== '' && pct === 0 ? ask('نسبة الربح صفر: ستبيع بلا ربح. هل أنت متأكد؟', 'نعم، احفظ', doSave) : doSave())

  const upload = async () => {
    setErr(null)
    try {
      const bytes = await pickSquare(512, true)
      if (!bytes) return
      setBusy(true)
      const { data: u } = await sb.auth.getUser()
      const path = `${u.user.id}/logo.png`
      const { error } = await sb.storage.from('reseller-logos').upload(path, bytes, { upsert: true, contentType: 'image/png' })
      if (error) throw error
      await rpc('reseller_save_store', { p: { logo_path: path } }); await reload(); flash('تغيّر الشعار')
    } catch (x) { setErr(x?.code === 'P0001' ? errText(x) : 'تعذّر رفع الصورة. جرّب صورة أخرى.') } finally { setBusy(false) }
  }

  const toggle = async (c) => {
    const on = mine.has(c.id)
    if (on && mine.size === 1) return flash('اترك صنفاً واحداً على الأقل')
    try {
      const { error } = on ? await sb.from('reseller_categories').delete().eq('store_id', store.id).eq('category_id', c.id) : await sb.from('reseller_categories').insert({ store_id: store.id, category_id: c.id })
      if (error) throw error
      const n = new Set(mine); on ? n.delete(c.id) : n.add(c.id); setMine(n)
    } catch (x) { flash(errText(x)) }
  }

  return (
    <View style={{ gap: 28 }}>
      {err && <Notice tone="bad">{err}</Notice>}
      {locked && <Notice tone="info">متجرك قيد المراجعة: الاسم والشعار لا يتغيّران الآن.</Notice>}

      <View style={[st.row, { gap: 16 }]}>
        <View style={{ width: 80, height: 80, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: f.color }}>
          {/* ?v: الشعار يُستبدل بنفس الاسم، فلا تعرض الصورة المخزّنة القديمة */}
          {store.logo_path ? <Image source={{ uri: `${logoUrl(store.logo_path)}?v=${store.updated_at ?? ''}` }} style={{ width: 80, height: 80 }} /> : <Txt w={900} s={32} c="#fff">{initial(f.name)}</Txt>}
        </View>
        <View style={{ flex: 1 }}>
          <TextBtn title={store.logo_path ? 'تغيير الشعار' : 'رفع شعار'} c={locked || busy ? C.mute : C.ink} onPress={locked || busy ? undefined : upload} />
          <Txt s={13} lh={20} c={C.mute}>اختياري. بدونه نعرض أول حرف من اسمك بلون متجرك.</Txt>
        </View>
      </View>

      <Field label="اسم المتجر"><Input value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={40} editable={!locked} style={locked && { color: C.mute }} /></Field>
      <View>
        <Txt w={700} s={14} c={C.ink2} style={{ marginBottom: 12 }}>لون المتجر</Txt>
        <View accessibilityRole="radiogroup" style={[st.row, { flexWrap: 'wrap', gap: 12 }]}>
          {COLORS.map((c) => (
            <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: f.color === c }} accessibilityLabel={`اللون ${c}`} onPress={() => setF({ ...f, color: c })}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c }}>
              {f.color === c && <View style={{ position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderRadius: 27, borderWidth: 2, borderColor: C.ink }} />}
            </Pressable>
          ))}
        </View>
      </View>
      <Field label="نسبة الربح على كل منتج (٪)" hint="تُضاف على سعر كل منتج جاهز. وتستطيع تخصيص سعر أي منتج من «المنتجات».">
        <Input keyboardType="number-pad" value={f.pct} onChangeText={(v) => setF({ ...f, pct: v.replace(/[^\d٠-٩]/g, '').slice(0, 4) })} style={{ width: 128, textAlign: 'center', fontSize: 18, fontFamily: 'Tajawal_700Bold' }} />
      </Field>
      <Field label="رقم واتساب للزبائن (اختياري)"><Input keyboardType="phone-pad" value={f.whatsapp} onChangeText={(v) => setF({ ...f, whatsapp: v })} placeholder="07701234567" /></Field>
      <Field label="نبذة عن متجرك (اختياري)"><Input multiline maxLength={500} value={f.about} onChangeText={(v) => setF({ ...f, about: v })} /></Field>

      <View>
        <Txt w={700} s={14} c={C.ink2} style={{ marginBottom: 12 }}>الأصناف التي تبيعها</Txt>
        {cats ? (
          <View style={[st.row, { flexWrap: 'wrap', gap: 8 }]}>
            {cats.map((c) => {
              const on = mine.has(c.id)
              return (
                <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggle(c)}
                  style={[{ minHeight: 44, borderRadius: 999, paddingHorizontal: 20, justifyContent: 'center' }, on ? { backgroundColor: C.ink } : { backgroundColor: C.card, borderWidth: 1, borderColor: C.line }]}>
                  <Txt w={on ? 700 : 500} s={14} c={on ? '#fff' : C.ink2}>{c.name}</Txt>
                </Pressable>
              )
            })}
          </View>
        ) : <Skeleton h={44} r={22} />}
      </View>

      <Btn variant="ink" busy={busy} disabled={f.name.trim().length < 2} title="حفظ الإعدادات" onPress={save} />
    </View>
  )
}

function Requests({ store, flash }) {
  const [rows, setRows] = useState(null)
  const [f, setF] = useState({ name: '', url: '', qty: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const load = () => q(sb.from('reseller_product_requests').select('id,name,status,reply,created_at').order('created_at', { ascending: false }).limit(30)).then(setRows).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])
  const send = async () => {
    setBusy(true); setErr(null)
    try {
      const url = f.url.trim()
      const qty = +latin(f.qty).replace(/\D/g, '')
      await q(sb.from('reseller_product_requests').insert({ store_id: store.id, name: f.name.trim(), url: url ? (/^https?:\/\//.test(url) ? url.replace(/^http:/, 'https:') : `https://${url}`) : null, expected_qty: qty > 0 ? qty : null, note: f.note.trim() || null }))
      setF({ name: '', url: '', qty: '', note: '' }); flash('أُرسل طلبك'); load()
    } catch (x) { setErr(/20 طلب/.test(x?.message ?? '') ? x.message : errText(x)) } finally { setBusy(false) }
  }
  return (
    <View style={{ gap: 32 }}>
      <View style={{ gap: 20 }}>
        <Txt lh={28} c={C.ink2}>اكتب اسم المنتج الذي تريده، وسنرد عليك إن كان بالإمكان توفيره.</Txt>
        {err && <Notice tone="bad">{err}</Notice>}
        <Field label="اسم المنتج"><Input value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={120} /></Field>
        <Field label="رابط المنتج (اختياري)"><Input value={f.url} onChangeText={(v) => setF({ ...f, url: v })} placeholder="https://" keyboardType="url" autoCapitalize="none" /></Field>
        <Field label="الكمية التي تتوقع بيعها (اختياري)"><Input keyboardType="number-pad" value={f.qty} onChangeText={(v) => setF({ ...f, qty: v })} /></Field>
        <Field label="ملاحظة (اختياري)"><Input multiline maxLength={500} value={f.note} onChangeText={(v) => setF({ ...f, note: v })} /></Field>
        <Btn variant="ink" busy={busy} disabled={f.name.trim().length < 2} title="أرسل الطلب" onPress={send} />
      </View>
      {rows?.length > 0 && (
        <View>
          <Txt w={800} s={16} style={{ marginBottom: 12 }}>طلباتك</Txt>
          <Card style={{ paddingHorizontal: 20 }}>
            {rows.map((r, i) => (
              <View key={r.id} style={[{ paddingVertical: 16 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                <View style={[st.row, { justifyContent: 'space-between', gap: 12 }]}><Txt w={700} style={{ flex: 1 }}>{r.name}</Txt><Badge tone={RSTATUS[r.status][1]}>{RSTATUS[r.status][0]}</Badge></View>
                {r.reply && <Txt s={14} lh={24} c={C.ink2} style={{ marginTop: 4 }}>{r.reply}</Txt>}
              </View>
            ))}
          </Card>
        </View>
      )}
    </View>
  )
}
