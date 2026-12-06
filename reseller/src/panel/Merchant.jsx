import { useEffect, useRef, useState } from 'react'
import { errText } from '../lib/config'
import { iqd, latin, phoneOf } from '../lib/format'
import { Badge, Button, Field, Notice, Sheet, StateScreen, field } from '../ui'
import { AccountForm } from './Earnings'
import { squareImage } from './Products'
import { rpc, sb } from './sb'

// تجّار الرمادي: يعرضون بضاعتهم للمروّجين، ويسلّمون القطعة لمحل الرفاعي بعد الطلب، وعمولة رزق ثابتة على كل طلب.
const mcEmail = (local) => `mc964${local.slice(1)}@phone.invalid`
const imgUrl = (path) => sb.storage.from('merchant-products').getPublicUrl(path).data.publicUrl
const toInt = (s) => Math.round(+latin(s).replace(/\D/g, '')) || 0
const when = (t) => new Date(t).toLocaleDateString('ar-IQ-u-nu-latn', { day: 'numeric', month: 'short' })

/** دخول التاجر أو طلب انضمامه */
export function MerchantLogin() {
  const [mode, setMode] = useState('new')
  const [f, setF] = useState({ phone: '', password: '', name: '', shop: '', zone: '', address: '' })
  const [zones, setZones] = useState([])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (p) => { setF({ ...f, ...p }); setErr(null) }
  useEffect(() => { rpc('merchant_zones').then(setZones).catch(() => {}) }, [])

  const submit = async (e) => {
    e.preventDefault()
    const phone = phoneOf(f.phone)
    if (!phone) return setErr('أدخل رقم موبايل عراقي صحيح، مثل 07701234567')
    if (f.password.length < 8) return setErr('كلمة السر من 8 أحرف على الأقل')
    if (mode === 'new' && (f.name.trim().length < 2 || f.shop.trim().length < 2)) return setErr('اكتب اسمك واسم محلك')
    if (mode === 'new' && !f.zone) return setErr('اختر منطقة محلك')
    setBusy(true); setErr(null)
    try {
      if (mode === 'new') {
        const r = await rpc('merchant_phone_register', { p_phone: phone, p_password: f.password, p_name: f.name.trim(), p_shop: f.shop.trim(), p_zone_id: +f.zone, p_address: f.address.trim() })
        if (r?.status === 'exists') { setMode('in'); return setErr('هذا الرقم مسجَّل كتاجر. ادخل بكلمة السر.') }
      }
      const { error } = await sb.auth.signInWithPassword({ email: mcEmail(phone), password: f.password })
      if (error) throw Object.assign(new Error(/invalid/i.test(error.message) ? 'رقم الهاتف أو كلمة السر غير صحيحة' : 'تعذّر الدخول، حاول مرة أخرى'), { code: 'P0001' })
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <p className="text-[15px] leading-7 text-ink-2">اعرض بضاعة محلك على مروّجي رزق. بعد كل طلب تسلّم القطعة لمحل الرفاعي ونحن نوصلها. عمولتنا مبلغ ثابت على كل طلب، والباقي لك. <b className="text-ink">حالياً في الرمادي فقط.</b></p>
      {err && <Notice tone="bad">{err}</Notice>}
      {mode === 'new' && <>
        <Field id="m-name" label="اسمك"><input id="m-name" className={field} value={f.name} maxLength={80} autoComplete="name" onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field id="m-shop" label="اسم المحل"><input id="m-shop" className={field} value={f.shop} maxLength={80} onChange={(e) => set({ shop: e.target.value })} /></Field>
        <Field id="m-zone" label="منطقة المحل">
          <select id="m-zone" className={field} value={f.zone} onChange={(e) => set({ zone: e.target.value })}>
            <option value="">اختر…</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
        </Field>
        <Field id="m-addr" label="عنوان المحل"><input id="m-addr" className={field} value={f.address} maxLength={200} onChange={(e) => set({ address: e.target.value })} /></Field>
      </>}
      <Field id="m-phone" label="رقم الموبايل">
        <input id="m-phone" className={`${field} num text-right`} dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder="07701234567" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
      </Field>
      <Field id="m-pass" label="كلمة السر" hint={mode === 'new' ? '8 أحرف على الأقل.' : undefined}>
        <input id="m-pass" className={field} type="password" autoComplete={mode === 'new' ? 'new-password' : 'current-password'} value={f.password} onChange={(e) => set({ password: e.target.value })} />
      </Field>
      <Button variant="ink" type="submit" disabled={busy}>{busy ? 'لحظة…' : mode === 'new' ? 'أرسل طلب الانضمام' : 'دخول التاجر'}</Button>
      <p className="text-center text-[15px] text-ink-2">
        {mode === 'new' ? 'سجّلت من قبل؟ ' : 'تاجر جديد؟ '}
        <button type="button" onClick={() => { setMode(mode === 'new' ? 'in' : 'new'); setErr(null) }} className="min-h-11 font-bold text-ink underline decoration-line decoration-2 underline-offset-8">{mode === 'new' ? 'ادخل' : 'اطلب الانضمام'}</button>
      </p>
    </form>
  )
}

const TABS = [['', 'بضاعتي'], ['sales', 'المبيعات'], ['money', 'أرباحي']]

/** لوحة التاجر */
export function MerchantPanel({ m, tab, reload, flash }) {
  const out = <Button variant="ink" onClick={() => sb.auth.signOut()}>خروج</Button>
  if (m.status === 'pending') return <StateScreen title="طلبك قيد المراجعة" text={`أهلاً ${m.name}. نراجع طلب «${m.shop_name}» ونخبرك قريباً. ادخل لاحقاً بنفس الرقم وكلمة السر.`} action={out} />
  if (m.status === 'rejected') return <StateScreen title="لم يُقبل طلبك" text={m.reason || 'تواصل مع الإدارة للتفاصيل.'} action={out} />
  const t = TABS.some(([k]) => k === tab) ? tab : ''
  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-16">
      <header className="flex items-center gap-3 px-5 pb-3 pt-5">
        <div className="min-w-0 flex-1"><p className="truncate text-[17px] font-extrabold leading-6">{m.shop_name}</p><p className="text-[12px] text-mute">لوحة التاجر على <b className="font-extrabold text-brand">رزق</b> · {m.zone}</p></div>
        <button type="button" onClick={() => sb.auth.signOut()} className="min-h-11 rounded-2xl px-3 text-[13px] font-bold text-mute hover:bg-wash hover:text-ink">خروج</button>
      </header>
      <nav className="mx-5 grid grid-cols-3 rounded-2xl bg-wash p-1" aria-label="التنقل">
        {TABS.map(([k, label]) => <a key={k} href={`#/${k}`} aria-current={t === k ? 'page' : undefined}
          className={`grid min-h-12 place-items-center rounded-xl text-[15px] ${t === k ? 'bg-card font-bold shadow-[var(--shadow-card)]' : 'font-medium text-mute'}`}>{label}</a>)}
      </nav>
      <main className="px-5 pt-6">
        {m.status === 'suspended' && <p className="mb-5 rounded-2xl border-s-4 border-bad bg-[#fcefee] p-4 text-[15px]"><b>حسابك موقوف</b> وبضاعتك مخفية. أرباحك محفوظة. تواصل مع الإدارة.</p>}
        {!m.enabled && <p className="mb-5 rounded-2xl border-s-4 border-warn bg-[#fbf5e9] p-4 text-[15px]">عرض بضاعة التجار متوقف مؤقتاً من الإدارة.</p>}
        {t === 'sales' ? <Sales /> : t === 'money' ? <Money m={m} reload={reload} flash={flash} /> : <Goods m={m} flash={flash} />}
      </main>
    </div>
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
  if (!rows) return <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="skeleton h-20 rounded-2xl" />)}</div>
  return (
    <div>
      <p className="text-[15px] leading-7 text-ink-2">أضف قطعك بسعرك. نراجع كل قطعة قبل ظهورها للمروّجين. عند كل طلب يظهر في «المبيعات» ويتصل بك محل الرفاعي، فتسلّمه القطعة. عمولة رزق <b className="text-ink">{iqd(m.fee)}</b> على كل طلب.</p>
      <Button variant="ink" className="mt-6" onClick={() => setEdit({})}>إضافة قطعة</Button>
      {rows.length === 0 ? <p className="py-12 text-center text-mute">لم تضف بضاعة بعد.</p> : (
        <ul className="mt-6 divide-y hairline">{rows.map((p) => (
          <li key={p.id}><button type="button" onClick={() => setEdit(p)} className="flex w-full items-center gap-4 py-4 text-start">
            <img src={imgUrl(p.image_path)} alt="" className={`size-16 shrink-0 rounded-2xl bg-wash object-cover ring-1 ring-line ${p.is_live ? '' : 'opacity-50'}`} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] font-medium leading-6">{p.name}</span>
              <span className="num mt-1 block text-[16px] font-extrabold">{iqd(p.price)} <span className="text-[13px] font-medium text-mute">· الكمية {p.qty} · بيع {p.sold}</span></span>
              <span className="mt-1 flex flex-wrap gap-1.5"><Badge tone={PST[p.status][1]}>{PST[p.status][0]}</Badge>{p.is_live ? <Badge tone="brand">معروض</Badge> : !p.is_available && <Badge>غير متوفر</Badge>}</span>
              {p.status === 'rejected' && p.reason && <span className="mt-1 block text-[13px] text-bad">{p.reason}</span>}
            </span>
          </button></li>))}
        </ul>
      )}
      {edit && <GoodSheet p={edit} min={m.min_price} onClose={() => setEdit(null)} onDone={(msg) => { setEdit(null); flash(msg); load() }} />}
    </div>
  )
}

function GoodSheet({ p, min, onClose, onDone }) {
  const [f, setF] = useState({ name: p.name ?? '', price: p.price ? String(p.price) : '', qty: String(p.qty ?? 1), description: p.description ?? '', category_id: p.category_id ?? '', is_available: p.is_available ?? true })
  const [img, setImg] = useState(p.image_path ?? null)
  const [cats, setCats] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const file = useRef(null)
  useEffect(() => { rpc('merchant_categories').then(setCats).catch(() => {}) }, [])
  const price = toInt(f.price)

  const upload = async (e) => {
    const x = e.target.files?.[0]; e.target.value = ''
    if (!x) return
    setBusy(true); setErr(null)
    try {
      const { data: u } = await sb.auth.getUser()
      const path = `${u.user.id}/${crypto.randomUUID().slice(0, 12)}.jpg`
      const { error } = await sb.storage.from('merchant-products').upload(path, await (await squareImage(x)).arrayBuffer(), { contentType: 'image/jpeg' })
      if (error) throw error
      setImg(path)
    } catch { setErr('تعذّر رفع الصورة. جرّب صورة أخرى.') } finally { setBusy(false) }
  }
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try {
      await rpc('merchant_product_save', { p: { ...(p.id ? { id: p.id } : {}), name: f.name.trim(), description: f.description.trim(), price, qty: toInt(f.qty),
        image_path: img ?? '', category_id: f.category_id ? +f.category_id : null, is_available: f.is_available } })
      if (p.image_path && p.image_path !== img) sb.storage.from('merchant-products').remove([p.image_path]).catch(() => {})
      onDone(p.id ? 'حُفظت القطعة' : 'أُرسلت القطعة للمراجعة')
    } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }
  return (
    <Sheet title={p.id ? 'تعديل قطعة' : 'قطعة جديدة'} onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        {err && <Notice tone="bad">{err}</Notice>}
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => file.current.click()} disabled={busy} aria-label={img ? 'تغيير الصورة' : 'رفع صورة'} className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-wash ring-1 ring-line">
            {img ? <img src={imgUrl(img)} alt="" className="size-full object-cover" /> : <span className="text-[13px] font-bold text-mute">صورة القطعة</span>}
          </button>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={upload} />
          <p className="text-[13px] leading-6 text-mute">صورة حقيقية للقطعة وحدها، بلا أشخاص. تُقصّ مربعاً تلقائياً.</p>
        </div>
        <Field id="g-name" label="اسم القطعة"><input id="g-name" className={field} value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="g-price" label="سعرك (د.ع)" hint={`لا يقل عن ${iqd(min)}`}><input id="g-price" className={`${field} num text-start text-[18px] font-bold`} dir="ltr" inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <Field id="g-qty" label="الكمية عندك"><input id="g-qty" className={`${field} num text-start text-[18px] font-bold`} dir="ltr" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></Field>
        </div>
        <Field id="g-cat" label="القسم">
          <select id="g-cat" className={field} value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">اختر…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field id="g-desc" label="وصف قصير (اختياري)"><textarea id="g-desc" className={`${field} min-h-24 py-3`} rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <label className="flex min-h-13 items-center justify-between rounded-2xl bg-wash px-4">
          <span className="text-[15px] font-bold">متوفرة للبيع</span>
          <input type="checkbox" className="size-5 accent-[var(--color-ink)]" checked={f.is_available} onChange={(e) => setF({ ...f, is_available: e.target.checked })} />
        </label>
        {p.id && <p className="text-[13px] leading-6 text-mute">تغيير الاسم أو السعر أو الصورة أو الوصف أو القسم يعيد القطعة للمراجعة. الكمية والتوفر لا.</p>}
        <Button variant="ink" type="submit" disabled={busy || !img || !f.category_id || f.name.trim().length < 2 || price < min}>{busy ? 'لحظة…' : p.id ? 'حفظ' : 'أرسل للمراجعة'}</Button>
      </form>
    </Sheet>
  )
}

const OST = { new: ['سلّمها لمحل الرفاعي', 'warn'], confirmed: ['قيد التوصيل', 'brand'], delivered: ['وصلت للزبون', 'ok'], cancelled: ['أُلغي', 'mute'] }

function Sales() {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { rpc('merchant_sales_list', { p_limit: 100 }).then(setRows).catch((e) => setErr(errText(e))) }, [])
  if (err) return <Notice tone="bad">{err}</Notice>
  if (!rows) return <div className="skeleton h-24 rounded-2xl" />
  if (!rows.length) return <p className="py-12 text-center text-mute">لا مبيعات بعد. حين يطلب زبون قطعتك يظهر الطلب هنا ويتصل بك محل الرفاعي.</p>
  return (
    <ul className="space-y-3">{rows.map((s) => {
      const [label, tone] = s.status === 'new' && s.handed ? ['استلمها المحل', 'brand'] : OST[s.status]
      return (
        <li key={s.id} className="rounded-[22px] bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between"><b className="num">طلب {s.order_number}</b><Badge tone={tone}>{label}</Badge></div>
          <ul className="mt-2 text-[15px] leading-7 text-ink-2">{s.items?.map((i, n) => <li key={n}>{i.name} × <span className="num">{i.qty}</span></li>)}</ul>
          <p className="mt-2 text-[13px] text-mute">{when(s.created_at)} · المبلغ <span className="num">{iqd(s.gross)}</span> − عمولة <span className="num">{iqd(s.fee)}</span> = <b className="num text-ink">{iqd(s.net)}</b></p>
        </li>)
    })}</ul>
  )
}

const PAY = { open: ['بانتظار التحويل', 'warn'], paid: ['تم التحويل', 'ok'], cancelled: ['ألغيتَه', 'mute'], rejected: ['رُفض', 'bad'] }
const METHOD = { zaincash: 'زين كاش', qicard: 'كي كارد' }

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
  if (!b) return <div className="skeleton h-40 rounded-[24px]" />
  return (
    <div className="space-y-7">
      <section className="rounded-[24px] bg-ink p-6 text-white">
        <p className="text-[13px] font-bold text-white/60">متاح للاستلام الآن</p>
        <p className="num mt-2 text-[40px] font-black leading-[48px]">{iqd(b.available)}</p>
        {b.open_payout ? (
          <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-4 py-2.5 text-[14px]">
            <span>طلبتَ استلام <b className="num">{iqd(b.open_payout.amount)}</b> · بانتظار التحويل</span>
            <button type="button" disabled={busy} onClick={() => act('merchant_cancel_payout', { p_id: b.open_payout.id }, 'أُلغي الطلب')} className="min-h-10 font-bold">إلغاء</button>
          </div>
        ) : <button type="button" disabled={busy || b.available <= 0} onClick={() => (m.pay_method ? act('merchant_request_payout', undefined, 'أُرسل طلب الاستلام') : setSheet(true))}
          className="mt-6 min-h-13 w-full rounded-2xl bg-white text-[16px] font-bold text-ink disabled:opacity-40">اطلب استلام أرباحي</button>}
      </section>
      <p className="-mt-4 text-[13px] leading-6 text-mute">يصير المبلغ متاحاً بعد {b.hold_days} أيام من وصول الطلب للزبون. التحويل يدوي من الإدارة.</p>
      <div className="grid grid-cols-2 gap-3">
        {[['طلبات لم تصل بعد', b.pending], ['في مهلة الاستحقاق', b.held], ['استلمتَه سابقاً', b.paid], ['عمولة رزق المدفوعة', b.fees]].map(([t, v]) => (
          <div key={t} className="rounded-[22px] bg-card p-5 shadow-[var(--shadow-card)]"><p className="text-[13px] text-mute">{t}</p><p className="num mt-1 text-[19px] font-extrabold">{iqd(v)}</p></div>))}
      </div>
      <section className="rounded-[22px] bg-card p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between"><h2 className="text-[16px] font-extrabold">حساب الاستلام</h2>
          <button type="button" onClick={() => setSheet(true)} className="min-h-11 px-1 text-[14px] font-bold underline decoration-line decoration-2 underline-offset-8">{m.pay_method ? 'تغيير' : 'إضافة'}</button></div>
        <p className="mt-1 text-[15px]">{m.pay_method ? <>{METHOD[m.pay_method]} · <span dir="ltr" className="num">{m.pay_account}</span> · {m.pay_holder}</> : 'لم تضف حساباً بعد.'}</p>
      </section>
      {b.payouts.length > 0 && (
        <ul className="divide-y hairline rounded-[22px] bg-card px-5 shadow-[var(--shadow-card)]">{b.payouts.map((p) => (
          <li key={p.id} className="flex items-center justify-between py-4"><span><b className="num">{iqd(p.amount)}</b><br /><span className="text-[13px] text-mute">{when(p.created_at)}{p.reference ? ` · مرجع ${p.reference}` : ''}</span></span>
            <Badge tone={PAY[p.status][1]}>{PAY[p.status][0]}</Badge></li>))}</ul>
      )}
      {sheet && <Sheet title="أين تستلم أرباحك؟" onClose={() => setSheet(false)}>
        <AccountForm fn="merchant_save_account" holder={m.name} onSaved={async () => { setSheet(false); flash('حُفظ الحساب'); await reload(); load() }} />
      </Sheet>}
    </div>
  )
}
