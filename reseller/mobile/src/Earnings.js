import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { iqd, latin } from '../../src/lib/format'
import { errText, q, rpc, sb } from './sb'
import { C } from './theme'
import { Badge, Btn, Card, Field, Input, Notice, Segmented, Sheet, Skeleton, TextBtn, Txt, st } from './ui'

export const METHOD = { zaincash: 'زين كاش', qicard: 'كي كارد' }
const PSTATUS = { open: ['بانتظار التحويل', 'warn'], paid: ['تم التحويل', 'ok'], cancelled: ['ألغيتَه', 'mute'], rejected: ['رُفض', 'bad'] }
export const mask = (n) => `⁦••••${String(n).slice(-4)}⁩`   // عزل من اليسار لليمين: لا ينقلب داخل النص العربي
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` }

/** أرباحي: الأرقام بلغة بسيطة. حساب الاستلام يُضاف في معالج التسجيل، ويُغيَّر من هنا. */
export default function Earnings({ me, flash }) {
  const [bal, setBal] = useState(null)
  const [accts, setAccts] = useState([])
  const [pays, setPays] = useState([])
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  const load = async () => {
    try {
      const [b, a, p] = await Promise.all([rpc('reseller_balance'),
        q(sb.from('reseller_payout_accounts').select('id,method,account_no,holder_name').eq('is_current', true)),
        q(sb.from('reseller_payouts').select('id,amount,status,origin,reference,reason,created_at').order('created_at', { ascending: false }).limit(10))])
      setBal(b); setAccts(a); setPays(p); setErr(null)
    } catch (e) { setErr(errText(e)) }
  }
  useEffect(() => { load() }, [])

  const open = pays.find((p) => p.status === 'open')
  const request = async (method) => {
    setBusy(true)
    try { await rpc('reseller_request_payout', { p_method: method ?? null }); flash('أُرسل طلب الاستلام'); await load() } catch (e) { flash(errText(e)) } finally { setBusy(false) }
  }
  const press = () => (accts.length ? request(accts[0].method) : setSheet(true))

  if (err) return <Notice tone="bad">{err}</Notice>
  if (!bal) return <View style={{ gap: 12 }}><Skeleton h={160} r={24} /><Skeleton /></View>

  return (
    <View style={{ gap: 28 }}>
      <View>
        <View style={{ borderRadius: 24, backgroundColor: C.ink, padding: 24 }}>
          <Txt w={700} s={13} c="rgba(255,255,255,.6)">متاح للاستلام الآن</Txt>
          <Txt w={900} s={40} lh={48} c="#fff" style={{ marginTop: 8 }}>{iqd(bal.available)}</Txt>
          {open ? (
            <View style={[st.row, { justifyContent: 'space-between', gap: 12, marginTop: 24, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.1)', paddingHorizontal: 16, paddingVertical: 10 }]}>
              <Txt s={14} c="#fff" style={{ flex: 1 }}>طلبتَ استلام <Txt w={700} s={14} c="#fff">{iqd(open.amount)}</Txt> · بانتظار التحويل</Txt>
              <TextBtn title="إلغاء" c="#fff" s={14} onPress={async () => { try { await rpc('reseller_cancel_payout', { p_id: open.id }); flash('أُلغي الطلب'); load() } catch (e) { flash(errText(e)) } }} />
            </View>
          ) : <Btn variant="white" title="اطلب استلام أرباحي" busy={busy} disabled={bal.available <= 0} onPress={press} style={{ marginTop: 24 }} />}
        </View>
        <Txt s={13} lh={24} c={C.mute} style={{ marginTop: 10 }}>عندما يبلغ المتاح {iqd(bal.threshold)} نطلب لك الاستلام تلقائياً. التحويل يتم يدوياً من الإدارة.</Txt>
      </View>

      <View style={[st.row, { flexWrap: 'wrap', gap: 12 }]}>
        {[['قيد الانتظار', bal.pending, 'طلبات لم تُسلَّم بعد'], ['مهلة الاستحقاق', bal.held, `${bal.hold_days} أيام بعد التسليم`], ['محجوز لطلب استلام', bal.reserved, ''], ['استلمتَه سابقاً', bal.paid, '']].map(([t, v, h]) => (
          <Card key={t} style={{ padding: 20, flexBasis: '47%', flexGrow: 1 }}>
            <Txt s={13} c={C.mute}>{t}</Txt><Txt w={800} s={19} style={{ marginTop: 4 }}>{iqd(v)}</Txt>{h ? <Txt s={12} c={C.mute}>{h}</Txt> : null}
          </Card>
        ))}
      </View>

      <Card style={{ padding: 20 }}>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Txt w={800} s={16}>حساب الاستلام</Txt>
          <TextBtn s={14} title={accts.length ? 'تغيير' : 'إضافة'} onPress={() => setSheet(true)} />
        </View>
        {accts.length ? accts.map((a) => <Txt key={a.id} style={{ marginTop: 4 }}>{METHOD[a.method]} · {mask(a.account_no)} · {a.holder_name}</Txt>)
          : <Txt lh={28} c={C.ink2} style={{ marginTop: 4 }}>لم تضف حساباً بعد. أضفه لنحوّل لك أرباحك.</Txt>}
      </Card>

      {pays.length > 0 && (
        <View>
          <Txt w={800} s={16} style={{ marginBottom: 12 }}>طلبات الاستلام</Txt>
          <Card style={{ paddingHorizontal: 20 }}>
            {pays.map((p, i) => (
              <View key={p.id} style={[st.row, { justifyContent: 'space-between', paddingVertical: 16 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                <View><Txt w={700}>{iqd(p.amount)}</Txt><Txt s={13} c={C.mute}>{day(p.created_at)}{p.reference ? ` · مرجع ${p.reference}` : ''}</Txt></View>
                <Badge tone={PSTATUS[p.status][1]}>{PSTATUS[p.status][0]}</Badge>
              </View>
            ))}
          </Card>
        </View>
      )}
      {sheet && (
        <Sheet title="أين تستلم أرباحك؟" onClose={() => setSheet(false)}>
          <AccountForm cur={accts[0]} holder={me.name} onSaved={async (method) => { setSheet(false); flash('حُفظ الحساب'); await load(); if (bal.available > 0 && !open) request(method) }} />
        </Sheet>
      )}
    </View>
  )
}

/** حساب الاستلام: زين كاش (رقم الهاتف) أو كي كارد (رقم الحساب فقط). يُستعمل في المعالج وفي «أرباحي». */
export function AccountForm({ cur, holder, onSaved, label = 'حفظ', fn = 'reseller_save_payout_account' }) {
  const [method, setMethod] = useState(cur?.method ?? 'zaincash')
  const [no, setNo] = useState('')
  const [name, setName] = useState(cur?.holder_name ?? holder ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const n = latin(no).replace(/\s/g, '')
  const bad = method === 'zaincash' ? !/^07\d{9}$/.test(n) : !/^\d{6,15}$/.test(n)
  const save = async () => {
    setBusy(true); setErr(null)
    try { await rpc(fn, { p_method: method, p_account_no: n, p_holder: name.trim() }); onSaved(method) } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  return (
    <View style={{ gap: 20 }}>
      <Segmented value={method} onChange={setMethod} items={Object.entries(METHOD)} />
      {err && <Notice tone="bad">{err}</Notice>}
      <Field label={method === 'zaincash' ? 'رقم هاتف زين كاش' : 'رقم حساب كي كارد'} hint="رقم الحساب فقط. لا تكتب رقم البطاقة كاملاً ولا الرمز السري ولا تاريخ الانتهاء ولا رمز التحقق.">
        <Input keyboardType="number-pad" value={no} onChangeText={setNo} placeholder={method === 'zaincash' ? '07701234567' : ''} autoComplete="off" style={{ fontSize: 18 }} />
      </Field>
      <Field label="اسم صاحب الحساب"><Input value={name} onChangeText={setName} maxLength={80} /></Field>
      <Btn variant="ink" busy={busy} disabled={bad || name.trim().length < 2} title={label} onPress={save} />
    </View>
  )
}
