import { randomUUID } from 'expo-crypto'
import { useEffect, useMemo, useState } from 'react'
import { Image, Pressable, ScrollView, Switch, View } from 'react-native'
import { iqd, latin, norm } from '../../src/lib/format'
import { packName } from '../../src/lib/qty'
import { pickSquare } from './image'
import { ask } from './Orders'
import { errText, ownImageUrl, q, rpc, sb } from './sb'
import { C } from './theme'
import { Badge, Btn, Card, Chip, Field, Input, Notice, Segmented, Sheet, Skeletons, TextBtn, Txt, st } from './ui'

const PAGE = 40
const Thumb = ({ src, dim, size = 64 }) => (
  <View style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden', backgroundColor: C.wash, opacity: dim ? 0.4 : 1 }}>
    {src ? <Image source={{ uri: src }} style={{ width: size, height: size }} /> : null}
  </View>
)
const Sep = () => <View style={{ height: 1, backgroundColor: C.line }} />
const digits = (v) => Math.round(+latin(v).replace(/\D/g, '')) || 0

export default function Products(props) {
  return (
    <View>
      <Segmented value={props.sub === 'own' ? 'own' : ''} onChange={(k) => props.go('products', k)} items={[['', 'منتجات جاهزة'], ['own', 'منتجاتي الخاصة']]} />
      <View style={{ marginTop: 24 }}>{props.sub === 'own' ? <Own {...props} /> : <Ready {...props} />}</View>
    </View>
  )
}

/** المنتجات الجاهزة: المقترحة أولاً، ثم الكل. لمسة على الصورة تُخفي/تُظهر، والسطر يفتح السعر */
function Ready({ store, flash }) {
  const [rows, setRows] = useState(null)
  const [sug, setSug] = useState([])
  const [filter, setFilter] = useState({ q: '', cat: 0, hidden: false })
  const [more, setMore] = useState(PAGE)
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState(null)

  const load = () => Promise.all([rpc('reseller_catalog'), rpc('reseller_suggestions', { p_limit: 12 })])
    .then(([c, s]) => { setRows(c.filter((x) => x.base > 0)); setSug(s.map((x) => x.product_id)) }).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])

  const cats = useMemo(() => [...new Map((rows ?? []).map((r) => [r.category_id, r.category]))].sort((a, b) => a[1].localeCompare(b[1], 'ar')), [rows])
  const list = useMemo(() => {
    const t = norm(filter.q).trim()
    return (rows ?? []).filter((r) => (!filter.cat || r.category_id === filter.cat) && (!filter.hidden || !r.is_visible) && (!t || norm(r.name).includes(t)))
  }, [rows, filter])
  const toAdd = useMemo(() => sug.map((id) => rows?.find((r) => r.product_id === id)).filter((r) => r && !r.is_visible), [sug, rows])

  const upsert = (r, patch) => q(sb.from('reseller_products').upsert({ store_id: store.id, product_id: r.product_id, ...patch }, { onConflict: 'store_id,product_id' }))
  /** يحفظ ويعيد التحميل. prev: ما نعود إليه عند «تراجع» */
  const save = async (r, patch, prev, msg) => {
    try {
      await upsert(r, patch); await load()
      flash(msg, { label: 'تراجع', run: async () => { try { await upsert(r, prev); await load() } catch (e) { flash(errText(e)) } } })
    } catch (e) { flash(/row-level/.test(e?.message ?? '') ? 'لا يمكن التعديل الآن (المتجر موقوف)' : errText(e)) }
  }
  const unit = (r) => (r.pack_qty ? `لل${packName(r.pack_qty)} (${r.pack_qty} قطعة)` : 'للقطعة')
  const set = (patch) => { setFilter({ ...filter, ...patch }); setMore(PAGE) }

  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <Skeletons n={4} />

  return (
    <View>
      {toAdd.length > 0 && !filter.q && !filter.cat && (
        <Card style={{ padding: 20, borderRadius: 24, marginBottom: 32 }}>
          <Txt w={800} s={17}>أضف المنتجات التالية</Txt>
          <Txt s={14} c={C.ink2} style={{ marginTop: 2 }}>الأكثر طلباً، وليست في متجرك بعد.</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 16 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
            {toAdd.map((r) => (
              <View key={r.product_id} style={{ width: 144 }}>
                <Thumb src={r.image_url} size={144} />
                <Txt w={500} s={13} lh={20} numberOfLines={2} style={{ marginTop: 8, minHeight: 40 }}>{r.name}</Txt>
                <Txt s={12} c={C.mute}>ربحك {iqd(r.profit)}</Txt>
                <Btn variant="ink" small title="أضف" onPress={() => save(r, { is_visible: true }, { is_visible: false }, 'أُضيف إلى متجرك')} style={{ marginTop: 8, minHeight: 40, borderRadius: 999 }} />
              </View>
            ))}
          </ScrollView>
          {toAdd.length > 1 && <TextBtn s={14} style={{ marginTop: 12 }} title={`أضف الكل (${toAdd.length})`}
            onPress={async () => { try { await Promise.all(toAdd.map((r) => upsert(r, { is_visible: true }))); await load(); flash('أُضيفت كلها') } catch (e) { flash(errText(e)) } }} />}
        </Card>
      )}

      <Input value={filter.q} onChangeText={(v) => set({ q: v })} placeholder="ابحث في منتجاتك" accessibilityLabel="ابحث في منتجاتك" returnKeyType="search" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        <Chip on={filter.hidden} label="غير المعروضة" onPress={() => set({ hidden: !filter.hidden })} />
        {[[0, 'الكل'], ...cats].map(([id, name]) => <Chip key={id} on={filter.cat === id} label={name} onPress={() => set({ cat: id })} />)}
      </ScrollView>
      <Txt s={13} c={C.mute} style={{ marginTop: 16 }}>المس الصورة لإظهار المنتج في متجرك أو إخفائه، والمس الاسم لتعديل سعره.</Txt>

      <View style={{ marginTop: 4 }}>
        {list.slice(0, more).map((r, i) => (
          <View key={r.product_id}>
            {i > 0 && <Sep />}
            <View style={[st.row, { gap: 16, paddingVertical: 16 }]}>
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: r.is_visible }} accessibilityLabel={r.is_visible ? `إخفاء ${r.name}` : `إظهار ${r.name}`}
                onPress={() => save(r, { is_visible: !r.is_visible }, { is_visible: r.is_visible }, r.is_visible ? 'أُخفي من متجرك' : 'ظهر في متجرك')}>
                <Thumb src={r.image_url} dim={!r.is_visible} />
              </Pressable>
              <Pressable onPress={() => setEdit(r)} style={{ flex: 1 }}>
                <Txt w={500} lh={24} numberOfLines={2} c={r.is_visible ? C.ink : C.mute}>{r.name}</Txt>
                <View style={[st.row, { flexWrap: 'wrap', gap: 12, marginTop: 4 }]}>
                  <Txt w={800} s={16}>{iqd(r.price)}</Txt>
                  <Txt w={700} s={13} c={C.brandDeep}>ربحك {iqd(r.profit)}</Txt>
                </View>
                <View style={[st.row, { flexWrap: 'wrap', gap: 6, marginTop: 4 }]}>
                  <Txt s={12} c={C.mute}>{unit(r)}</Txt>
                  {r.has_override && <Badge tone="brand">سعر مخصّص</Badge>}{!r.is_visible && <Badge>غير معروض</Badge>}{!r.in_stock && <Badge tone="warn">نفد</Badge>}
                </View>
              </Pressable>
            </View>
          </View>
        ))}
      </View>
      {list.length === 0 && <Txt c={C.mute} center style={{ paddingVertical: 56 }}>لا منتجات مطابقة</Txt>}
      {list.length > more && <Btn variant="outline" title="عرض المزيد" onPress={() => setMore(more + PAGE)} style={{ marginTop: 16 }} />}
      {edit && <PriceSheet r={edit} onClose={() => setEdit(null)} onSave={(patch) => { const r = edit; setEdit(null); save(r, patch, { price_override: r.has_override ? r.price : null }, patch.price_override ? 'حُفظ السعر' : 'عاد السعر تلقائياً') }} />}
    </View>
  )
}

function PriceSheet({ r, onClose, onSave }) {
  const [v, setV] = useState(String(r.price))
  const price = digits(v)
  const low = price < r.base
  const submit = () => { if (!low && price > 0) onSave({ price_override: price }) }
  return (
    <Sheet title={r.name} onClose={onClose}>
      <Field label={`سعر البيع ${r.pack_qty ? `لل${packName(r.pack_qty)}` : 'للقطعة'} (د.ع)`}>
        <Input big autoFocus keyboardType="number-pad" value={v} onChangeText={setV} invalid={low} onSubmitEditing={submit} />
      </Field>
      <View style={[st.row, { gap: 12, marginTop: 16 }]}>
        <View style={{ flex: 1, borderRadius: 16, backgroundColor: C.wash, padding: 16 }}><Txt s={13} c={C.mute}>سعره عليك</Txt><Txt w={800} s={18} style={{ marginTop: 4 }}>{iqd(r.base)}</Txt></View>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, borderRadius: 16, backgroundColor: low ? C.badWash : C.brandSoft, padding: 16 }}>
          <Txt s={13} c={low ? C.bad : C.brandDeep}>{low ? 'أقل من سعره عليك' : 'ربحك'}</Txt>
          <Txt w={800} s={18} c={low ? C.bad : C.brandDeep} style={{ marginTop: 4 }}>{low ? '—' : iqd(price - r.base)}</Txt>
        </View>
      </View>
      <View style={[st.row, { gap: 12, marginTop: 24 }]}>
        <Btn variant="ink" title="حفظ" disabled={low || price <= 0} onPress={submit} style={{ flex: 1 }} />
        {r.has_override && <Btn variant="quiet" title="السعر التلقائي" onPress={() => onSave({ price_override: null })} />}
      </View>
    </Sheet>
  )
}

// ---------------------------------------------------------------------
// منتجاتي الخاصة: يراجعها فريق الإدارة قبل ظهورها، وتوصيلها على صاحب المتجر
// ---------------------------------------------------------------------
const STATUS = { pending: ['بانتظار المراجعة', 'warn'], approved: ['معروض', 'ok'], rejected: ['مرفوض', 'bad'] }

function Own({ store, flash }) {
  const [rows, setRows] = useState(null)
  const [fee, setFee] = useState(null)
  const [edit, setEdit] = useState(null)               // {} جديد، أو صف
  const [err, setErr] = useState(null)
  const load = () => Promise.all([
    q(sb.from('reseller_own_products').select('*').order('created_at', { ascending: false })),
    q(sb.from('reseller_stores').select('own_delivery_fee').eq('id', store.id).single()),
  ]).then(([p, s]) => { setRows(p); setFee(s.own_delivery_fee) }).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])

  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <Skeletons n={2} />
  return (
    <View>
      <Txt lh={28} c={C.ink2}>منتجات من عندك تبيعها في متجرك بجانب المنتجات الجاهزة. <Txt w={700}>توصيلها عليك</Txt>، ويراجعها فريقنا قبل أن تظهر للزبائن.</Txt>
      <FeeRow fee={fee} onSaved={(v) => { setFee(v); flash('حُفظت أجرة التوصيل') }} />
      <Btn variant="ink" title="إضافة منتج" onPress={() => setEdit({})} style={{ marginTop: 24 }} />
      {rows.length === 0 ? <Txt c={C.mute} center style={{ paddingVertical: 48 }}>لم تضف منتجات خاصة بعد.</Txt> : (
        <View style={{ marginTop: 24 }}>
          {rows.map((o, i) => (
            <View key={o.id}>
              {i > 0 && <Sep />}
              <Pressable onPress={() => setEdit(o)} style={[st.row, { gap: 16, paddingVertical: 16 }]}>
                <Thumb src={ownImageUrl(o.image_path)} dim={!o.is_available} />
                <View style={{ flex: 1 }}>
                  <Txt w={500} lh={24} numberOfLines={2}>{o.name}</Txt>
                  <Txt w={800} s={16} style={{ marginTop: 4 }}>{iqd(o.price)}</Txt>
                  <View style={[st.row, { flexWrap: 'wrap', gap: 6, marginTop: 4 }]}><Badge tone={STATUS[o.status][1]}>{STATUS[o.status][0]}</Badge>{!o.is_available && <Badge>غير متوفر</Badge>}</View>
                  {o.status === 'rejected' && o.reason && <Txt s={13} c={C.bad} style={{ marginTop: 4 }}>{o.reason}</Txt>}
                </View>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {edit && <OwnSheet o={edit} onClose={() => setEdit(null)} onDone={(msg) => { setEdit(null); flash(msg); load() }} />}
    </View>
  )
}

function FeeRow({ fee, onSaved }) {
  const [v, setV] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  if (v === null) {
    return (
      <View style={[st.row, { justifyContent: 'space-between', marginTop: 20, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, paddingHorizontal: 20, paddingVertical: 16 }]}>
        <View><Txt s={13} c={C.mute}>أجرة توصيل منتجاتك الخاصة</Txt><Txt w={800} s={17}>{fee ? iqd(fee) : 'مجاناً'}</Txt></View>
        <TextBtn s={14} title="تعديل" onPress={() => setV(String(fee ?? 0))} />
      </View>
    )
  }
  const n = digits(v)
  const save = async () => {
    setBusy(true); setErr(null)
    try { await rpc('reseller_own_set_fee', { p_fee: n }); onSaved(n); setV(null) } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  return (
    <View style={{ marginTop: 20, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 20 }}>
      <Field label="أجرة توصيل منتجاتك الخاصة (د.ع)" hint="يدفعها الزبون مرة واحدة لكل طلب. ضع 0 للتوصيل المجاني." error={err}>
        <Input autoFocus keyboardType="number-pad" value={v} onChangeText={setV} style={{ fontSize: 18, fontFamily: 'Tajawal_700Bold' }} onSubmitEditing={save} />
      </Field>
      <View style={[st.row, { gap: 12, marginTop: 16 }]}>
        <Btn variant="ink" title="حفظ" busy={busy} onPress={save} style={{ flex: 1 }} />
        <Btn variant="quiet" title="إلغاء" onPress={() => setV(null)} />
      </View>
    </View>
  )
}

function OwnSheet({ o, onClose, onDone }) {
  const [f, setF] = useState({ name: o.name ?? '', price: o.price ? String(o.price) : '', description: o.description ?? '', is_available: o.is_available ?? true })
  const [img, setImg] = useState(o.image_path ?? null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const price = digits(f.price)

  const upload = async () => {
    setErr(null)
    try {
      const bytes = await pickSquare(800)
      if (!bytes) return
      setBusy(true)
      const { data: u } = await sb.auth.getUser()
      const path = `${u.user.id}/${randomUUID().slice(0, 12)}.jpg`
      const { error } = await sb.storage.from('reseller-products').upload(path, bytes, { contentType: 'image/jpeg' })
      if (error) throw error
      setImg(path)
    } catch { setErr('تعذّر رفع الصورة. جرّب صورة أخرى.') } finally { setBusy(false) }
  }
  const save = async () => {
    setBusy(true); setErr(null)
    try {
      await rpc('reseller_own_save', { p: { ...(o.id ? { id: o.id } : {}), name: f.name.trim(), price, description: f.description.trim(), image_path: img ?? '', is_available: f.is_available } })
      if (o.image_path && o.image_path !== img) sb.storage.from('reseller-products').remove([o.image_path]).catch(() => {})   // الصورة القديمة لم تعد مستعملة
      onDone(o.id ? 'حُفظ المنتج' : 'أُرسل المنتج للمراجعة')
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  const remove = () => ask('حذف هذا المنتج نهائياً؟', 'حذف', async () => {
    setBusy(true)
    try {
      await rpc('reseller_own_delete', { p_id: o.id })
      if (o.image_path) sb.storage.from('reseller-products').remove([o.image_path]).catch(() => {})
      onDone('حُذف المنتج')
    } catch (x) { setErr(errText(x)); setBusy(false) }
  })
  return (
    <Sheet title={o.id ? 'تعديل منتج خاص' : 'منتج خاص جديد'} onClose={onClose}>
      <View style={{ gap: 20 }}>
        {err && <Notice tone="bad">{err}</Notice>}
        <View style={[st.row, { gap: 16 }]}>
          <Pressable onPress={upload} disabled={busy} accessibilityLabel={img ? 'تغيير صورة المنتج' : 'رفع صورة المنتج'}
            style={{ width: 96, height: 96, borderRadius: 16, overflow: 'hidden', backgroundColor: C.wash, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
            {img ? <Image source={{ uri: ownImageUrl(img) }} style={{ width: 96, height: 96 }} /> : <Txt w={700} s={13} c={C.mute}>صورة المنتج</Txt>}
          </Pressable>
          <Txt s={13} lh={24} c={C.mute} style={{ flex: 1 }}>صورة واضحة للمنتج وحده، بلا أشخاص. تُقصّ مربعاً تلقائياً.</Txt>
        </View>
        <Field label="اسم المنتج"><Input value={f.name} maxLength={120} onChangeText={(v) => setF({ ...f, name: v })} /></Field>
        <Field label="السعر (د.ع)"><Input keyboardType="number-pad" value={f.price} onChangeText={(v) => setF({ ...f, price: v })} style={{ fontSize: 18, fontFamily: 'Tajawal_700Bold' }} /></Field>
        <Field label="وصف قصير (اختياري)"><Input multiline maxLength={1000} value={f.description} onChangeText={(v) => setF({ ...f, description: v })} /></Field>
        <View style={[st.row, { justifyContent: 'space-between', minHeight: 52, borderRadius: 16, backgroundColor: C.wash, paddingHorizontal: 16 }]}>
          <Txt w={700}>متوفر للبيع</Txt>
          <Switch value={f.is_available} onValueChange={(v) => setF({ ...f, is_available: v })} trackColor={{ true: C.ink }} accessibilityLabel="متوفر للبيع" />
        </View>
        {o.id && <Txt s={13} lh={24} c={C.mute}>تعديل الاسم أو السعر أو الصورة أو الوصف يعيد المنتج للمراجعة.</Txt>}
        <Btn variant="ink" busy={busy} disabled={f.name.trim().length < 2 || price < 250} title={o.id ? 'حفظ' : 'أرسل للمراجعة'} onPress={save} />
        {o.id && <Btn variant="quiet" title="حذف المنتج" onPress={remove} disabled={busy} color={C.bad} style={{ backgroundColor: 'transparent' }} />}
      </View>
    </Sheet>
  )
}
