import { useEffect, useState } from 'react'
import { Alert, Linking, Platform, Pressable, View } from 'react-native'
import { iqd, num } from '../../src/lib/format'
import { packName } from '../../src/lib/qty'
import { errText, q, rpc, sb } from './sb'
import { C } from './theme'
import { Badge, Btn, Card, Input, Line, Notice, Segmented, Sheet, Skeletons, Txt, st } from './ui'

export const STATUS = { new: ['جديد', 'brand'], confirmed: ['مؤكّد', 'warn'], delivered: ['تم التسليم', 'ok'], cancelled: ['ملغى', 'mute'] }
const pad = (n) => String(n).padStart(2, '0')
const when = (t) => { const d = new Date(t); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} · ${pad(d.getHours())}:${pad(d.getMinutes())}` }
const qty = (i) => (i.pack_qty ? `${num(i.qty / i.pack_qty)} ${packName(i.pack_qty)}` : `${num(i.qty)} قطعة`)
/** تأكيد بحوار النظام (بدل confirm على الويب) */
export const ask = (title, yes, run) => Platform.OS === 'web' ? confirm(title) && run() : Alert.alert(title, undefined, [{ text: 'تراجع', style: 'cancel' }, { text: yes, style: 'destructive', onPress: run }])

export default function Orders(props) {
  const own = props.sub === 'own'
  return (
    <View>
      <Segmented value={own ? 'own' : ''} onChange={(k) => props.go('orders', k)} items={[['', 'طلبات جاهزة'], ['own', 'طلبات منتجاتي']]} />
      <View style={{ marginTop: 24 }}>{own ? <OwnOrders {...props} /> : <ReadyOrders {...props} />}</View>
    </View>
  )
}

function OrderCard({ head, children, open, onToggle }) {
  return (
    <Card style={{ overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ padding: 20 }}>{head}</Pressable>
      {open && <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 20, paddingBottom: 20, paddingTop: 16 }}>{children}</View>}
    </Card>
  )
}
const Head = ({ no, status, who, where, at, extra, right }) => (
  <View style={[st.row, { alignItems: 'flex-start', gap: 12 }]}>
    <View style={{ flex: 1 }}>
      <View style={[st.row, { gap: 8 }]}><Txt w={800} s={16}>{no}</Txt><Badge tone={STATUS[status]?.[1]}>{STATUS[status]?.[0] ?? status}</Badge></View>
      <Txt style={{ marginTop: 6 }}>{who} <Txt c={C.mute}>· {where}</Txt></Txt>
      <Txt s={12} c={C.mute}>{at}</Txt>
      {extra}
    </View>
    <View style={{ alignItems: 'flex-end' }}>{right}</View>
  </View>
)
const Empty = ({ children }) => <Txt s={16} lh={32} c={C.mute} center style={{ paddingVertical: 64 }}>{children}</Txt>

function ReadyOrders({ flash }) {
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(null)
  const [cancel, setCancel] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => rpc('reseller_my_orders', { p_limit: 50 }).then(setRows).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])

  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <Skeletons h={96} />
  if (!rows.length) return <Empty>لا طلبات بعد.{'\n'}عندما يطلب أحد من متجرك سيظهر هنا.</Empty>
  return (
    <View>
      <Txt s={14} lh={24} c={C.ink2} style={{ marginBottom: 16 }}>نجهّز هذه الطلبات ونوصّلها نحن. ربحك يصير متاحاً بعد التسليم بأيام.</Txt>
      <View style={{ gap: 12 }}>
        {rows.map((o) => (
          <OrderCard key={o.order_id} open={open === o.order_id} onToggle={() => setOpen(open === o.order_id ? null : o.order_id)} head={
            <Head no={`#${o.order_number}`} status={o.status} who={o.customer_name} where={o.delivery_zone} at={when(o.created_at)}
              extra={o.cancel_requested_at && <Txt w={700} s={13} c={C.warn} style={{ marginTop: 6 }}>طلبت الإلغاء — بانتظار الرد</Txt>}
              right={<><Txt w={800} s={16}>{iqd(o.subtotal)}</Txt>
                <Txt w={o.status === 'cancelled' ? 400 : 700} s={13} c={o.status === 'cancelled' ? C.mute : C.brandDeep} style={o.status === 'cancelled' && { textDecorationLine: 'line-through' }}>ربحك {iqd(o.profit)}</Txt></>} />
          }>
            <View style={{ gap: 8 }}>{o.items.map((i, k) => <Line key={k} k={<>{i.name} <Txt c={C.mute}>· {qty(i)}</Txt></>} v={iqd(i.price)} />)}</View>
            <View style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: C.line, gap: 4 }}>
              <Line k="التوصيل" v={o.delivery_fee ? iqd(o.delivery_fee) : 'مجاناً'} />
              <Line k="المطلوب من الزبون" v={iqd(o.total_amount)} bold />
            </View>
            {o.customer_phone && <Txt style={{ marginTop: 12 }} selectable>{o.customer_phone}</Txt>}
            {['new', 'confirmed'].includes(o.status) && !o.cancel_requested_at && <Btn variant="quiet" title="طلب إلغاء الطلب" onPress={() => setCancel(o)} style={{ marginTop: 20 }} />}
          </OrderCard>
        ))}
      </View>
      {cancel && <CancelSheet o={cancel} onClose={() => setCancel(null)} onDone={() => { setCancel(null); flash('أُرسل طلب الإلغاء'); load() }} />}
    </View>
  )
}

function CancelSheet({ o, onClose, onDone }) {
  const [why, setWhy] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const go = async () => {
    setBusy(true); setErr(null)
    try { await rpc('reseller_request_cancel', { p_order_id: o.order_id, p_reason: why.trim() || 'بلا سبب' }); onDone() } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  return (
    <Sheet title={`إلغاء الطلب #${o.order_number}؟`} onClose={onClose}>
      <View style={{ gap: 20 }}>
        <Txt lh={28} c={C.ink2}>نرسل طلبك للإدارة وهي تقرر. لن يتغيّر شيء حتى ترد.</Txt>
        {err && <Notice tone="bad">{err}</Notice>}
        <Input value={why} onChangeText={setWhy} multiline maxLength={300} placeholder="السبب (اختياري)" />
        <Btn variant="ink" busy={busy} title="أرسل طلب الإلغاء" onPress={go} />
      </View>
    </Sheet>
  )
}

/** طلبات منتجاتي الخاصة: أوصلها أنا، وأرى هاتف الزبون */
function OwnOrders({ flash }) {
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => q(sb.from('reseller_own_orders').select('*').order('created_at', { ascending: false }).limit(50)).then(setRows).catch((e) => setErr(errText(e)))
  useEffect(() => { load() }, [])
  const move = async (o, s, msg) => { try { await rpc('reseller_own_order_set', { p_id: o.id, p_status: s }); flash(msg); load() } catch (e) { flash(errText(e)) } }

  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <Skeletons n={2} h={96} />
  if (!rows.length) return <Empty>لا طلبات لمنتجاتك الخاصة بعد.</Empty>
  return (
    <View>
      <Txt s={14} lh={24} c={C.ink2} style={{ marginBottom: 16 }}>هذه الطلبات توصلها أنت، وتستلم ثمنها وأجرة توصيلها من الزبون مباشرة.</Txt>
      <View style={{ gap: 12 }}>
        {rows.map((o) => (
          <OrderCard key={o.id} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} head={
            <Head no={`م${o.order_no}`} status={o.status} who={o.customer_name} where={o.zone} at={`${when(o.created_at)}${o.main_order_number ? ` · مع الطلب #${o.main_order_number}` : ''}`}
              right={<Txt w={800} s={16}>{iqd(o.total)}</Txt>} />
          }>
            <Btn variant="quiet" title={o.customer_phone} s={17} onPress={() => Linking.openURL(`tel:${o.customer_phone}`)} />
            {o.note && <View style={{ marginTop: 12, borderRadius: 16, backgroundColor: C.wash, paddingHorizontal: 16, paddingVertical: 12 }}><Txt c={C.ink2}>{o.note}</Txt></View>}
            <View style={{ marginTop: 16, gap: 8 }}>{o.items.map((i, k) => <Line key={k} k={<>{i.name} <Txt c={C.mute}>· {num(i.qty)}</Txt></>} v={iqd(i.line_total)} />)}</View>
            <View style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: C.line, gap: 4 }}>
              <Line k="التوصيل" v={o.delivery_fee ? iqd(o.delivery_fee) : 'مجاناً'} />
              <Line k="تستلم من الزبون" v={iqd(o.total)} bold />
            </View>
            <View style={{ marginTop: 20, gap: 8 }}>
              {o.status === 'new' && <Btn variant="ink" title="تأكيد الطلب" onPress={() => move(o, 'confirmed', 'أُكّد الطلب')} />}
              {['new', 'confirmed'].includes(o.status) && <Btn title="تم التسليم" onPress={() => move(o, 'delivered', 'سُجّل التسليم')} />}
              {['new', 'confirmed'].includes(o.status) && <Btn variant="quiet" title="إلغاء الطلب" onPress={() => ask('إلغاء هذا الطلب؟', 'إلغاء الطلب', () => move(o, 'cancelled', 'أُلغي الطلب'))} />}
            </View>
          </OrderCard>
        ))}
      </View>
    </View>
  )
}
