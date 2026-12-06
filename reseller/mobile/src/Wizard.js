import { useEffect, useMemo, useState } from 'react'
import { Image, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { iqd, latin, num } from '../../src/lib/format'
import { AccountForm, METHOD, mask } from './Earnings'
import { Wordmark } from './Panel'
import { errText, priceFor, q, rpc, sb, storeUrl } from './sb'
import { C } from './theme'
import { DeleteAccount } from './More'
import { Btn, Card, Input, Notice, Sheet, Skeleton, TextBtn, Txt, st } from './ui'

const PRESETS = [10, 20, 30, 50]
const STEPS = ['اسم المتجر', 'ربحك', 'منتجاتك', 'حساب أرباحك', 'الإرسال']

/** معالج الإنشاء: خمس شاشات، سؤال في كل واحدة. كل خطوة تُحفظ في القاعدة فيستأنف من حيث توقف. */
export default function Wizard({ me, reload }) {
  const insets = useSafeAreaInsets()
  const store = me.store
  const [step, setStep] = useState(store ? 2 : 1)
  const [name, setName] = useState(store?.name ?? '')
  const [pct, setPct] = useState(store?.markup_type === 'percent' && store.markup_value > 0 ? store.markup_value : me.default_markup)
  const [custom, setCustom] = useState(false)
  const [rows, setRows] = useState([])                 // الكتالوج
  const [suggested, setSuggested] = useState([])       // ترتيب المقترحة
  const [picked, setPicked] = useState(null)           // Set
  const [browse, setBrowse] = useState(false)
  const [slug, setSlug] = useState(store?.slug ?? '')
  const [editSlug, setEditSlug] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [acct, setAcct] = useState(undefined)          // حساب الاستلام الحالي، null إن لم يُضف
  const [editAcct, setEditAcct] = useState(false)
  const [del, setDel] = useState(false)

  useEffect(() => {
    if (!store) return
    Promise.all([rpc('reseller_catalog'), rpc('reseller_suggestions', { p_limit: 12 })]).then(([c, s]) => {
      const ok = c.filter((r) => r.base > 0)
      setRows(ok); setSuggested(s.map((x) => x.product_id))
      // من عاد لمعالج بدأه: اختياره المحفوظ (فيه منتج مخفي) يبقى، وإلا فالمقترحة
      const saved = ok.some((r) => !r.is_visible) ? ok.filter((r) => r.is_visible).map((r) => r.product_id) : null
      setPicked((p) => p ?? new Set(saved ?? s.map((x) => x.product_id)))
    }).catch((e) => setErr(errText(e)))
  }, [store?.id])
  const loadAcct = () => q(sb.from('reseller_payout_accounts').select('method,account_no,holder_name').eq('is_current', true).limit(1)).then((a) => setAcct(a[0] ?? null)).catch(() => setAcct(null))
  useEffect(() => { if (store) loadAcct() }, [store?.id])

  const run = async (fn) => {
    setBusy(true); setErr(null)
    try { await fn() } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  const p = Math.min(100, Math.max(1, Math.round(+latin(pct)) || 0))
  const byId = useMemo(() => new Map(rows.map((r) => [r.product_id, r])), [rows])
  const sample = rows.find((r) => r.product_id === suggested[0]) ?? rows[0]
  const price = sample ? priceFor(sample.base, p) : 0
  const cats = useMemo(() => [...rows.reduce((m, r) => m.set(r.category, [...(m.get(r.category) ?? []), r]), new Map())], [rows])
  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  const choice = (r) => {
    const on = picked?.has(r.product_id)
    return (
      <Pressable key={r.product_id} accessibilityRole="checkbox" accessibilityState={{ checked: !!on }} onPress={() => toggle(r.product_id)}
        style={[st.row, { gap: 12, borderRadius: 16, backgroundColor: C.card, padding: 10, borderWidth: on ? 2 : 1, borderColor: on ? C.ink : C.line }]}>
        <View style={{ width: 64, height: 64, borderRadius: 12, overflow: 'hidden', backgroundColor: C.wash }}>{r.image_url ? <Image source={{ uri: r.image_url }} style={{ width: 64, height: 64 }} /> : null}</View>
        <View style={{ flex: 1 }}>
          <Txt w={500} s={14} lh={20} numberOfLines={2}>{r.name}</Txt>
          <Txt s={13} c={C.mute} style={{ marginTop: 4 }}>تبيعه {iqd(priceFor(r.base, p))} · ربحك {iqd(priceFor(r.base, p) - r.base)}</Txt>
        </View>
        <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...(on ? { backgroundColor: C.ink } : { borderWidth: 1, borderColor: C.line }) }}>
          {on && <Txt w={900} s={13} c="#fff" lh={18}>✓</Txt>}
        </View>
      </Pressable>
    )
  }
  const H = ({ t, d }) => <><Txt w={900} s={28} lh={40}>{t}</Txt><Txt w={300} s={16} lh={28} c={C.ink2} style={{ marginTop: 8 }}>{d}</Txt></>
  const Nav = ({ back, next }) => <View style={[st.row, { gap: 12, marginTop: 'auto', paddingTop: 40 }]}>{back}<View style={{ flex: 1 }}>{next}</View></View>
  const Back = ({ to }) => <Btn variant="quiet" title="رجوع" onPress={() => setStep(to)} style={{ paddingHorizontal: 24 }} />

  // الخطوة 3 قائمة طويلة: زر التالي مثبّت أسفل الشاشة
  const footer = step === 3 && (
    <View style={[st.row, { gap: 12, paddingHorizontal: 24, paddingTop: 16, paddingBottom: Math.max(14, insets.bottom), backgroundColor: 'rgba(248,246,241,.97)', borderTopWidth: 1, borderTopColor: C.line }]}>
      <Back to={2} />
      <Btn variant="ink" busy={busy} disabled={!picked?.size} title={`التالي · ${num(picked?.size ?? 0)} منتجاً`} style={{ flex: 1 }}
        onPress={() => run(async () => { await rpc('reseller_pick_products', { p_ids: [...picked] }); setStep(4) })} />
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: insets.top + 16, paddingBottom: step === 3 ? 24 : insets.bottom + 32 }}>
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Wordmark size={44} />
          <View style={[st.row, { gap: 16 }]}>
            <TextBtn title="حذف الحساب" c={C.mute} s={13} onPress={() => setDel(true)} />
            <TextBtn title="خروج" c={C.mute} s={13} onPress={() => sb.auth.signOut()} />
          </View>
        </View>
        {del && <Sheet title="حذف الحساب" onClose={() => setDel(false)}><DeleteAccount /></Sheet>}
        <View style={{ marginTop: 24 }} accessibilityLabel={`الخطوة ${step} من ${STEPS.length}`}>
          <View style={[st.row, { gap: 6 }]}>{STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? C.ink : C.line }} />)}</View>
          <Txt w={700} s={12} c={C.mute} style={{ marginTop: 12 }}>الخطوة {step} من {STEPS.length} · {STEPS[step - 1]}</Txt>
        </View>
        {err && <Notice tone="bad" style={{ marginTop: 20 }}>{err}</Notice>}

        <View style={{ flex: 1, marginTop: 24 }}>
          {step === 1 && <>
            <H t="ما اسم متجرك؟" d="هذا ما سيراه زبائنك. يمكنك تغييره لاحقاً." />
            <Input autoFocus value={name} onChangeText={setName} maxLength={40} placeholder="مثال: متجر النور" autoComplete="off" accessibilityLabel="اسم المتجر" style={{ marginTop: 28, minHeight: 60, fontSize: 18 }} />
            <Nav next={<Btn variant="ink" busy={busy} disabled={name.trim().length < 2} title="التالي" onPress={() => run(async () => { await rpc('reseller_quick_start', { p_name: name.trim() }); await reload(); setStep(2) })} />} />
          </>}

          {step === 2 && <>
            <H t="كم تريد أن تربح؟" d="نسبة تُضاف على سعر كل منتج، وهي ربحك. وتستطيع تغيير سعر أي منتج لاحقاً." />
            <View accessibilityRole="radiogroup" style={[st.row, { gap: 8, marginTop: 28 }]}>
              {PRESETS.map((v) => {
                const on = !custom && pct === v
                return (
                  <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setPct(v); setCustom(false) }}
                    style={{ flex: 1, minHeight: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center', ...(on ? { backgroundColor: C.ink } : { backgroundColor: C.card, borderWidth: 1, borderColor: C.line }) }}>
                    <Txt w={800} s={19} c={on ? '#fff' : C.ink}>{v}٪</Txt>
                  </Pressable>
                )
              })}
            </View>
            {custom ? (
              <View style={[st.row, { gap: 12, marginTop: 16 }]}>
                <Txt w={700}>نسبة أخرى</Txt>
                <Input autoFocus keyboardType="number-pad" value={String(latin(pct))} onChangeText={(v) => setPct(v.replace(/\D/g, '').slice(0, 3))} style={{ width: 112, textAlign: 'center', fontFamily: 'Tajawal_700Bold' }} />
                <Txt>٪</Txt>
              </View>
            ) : <TextBtn title="نسبة أخرى" onPress={() => setCustom(true)} style={{ alignSelf: 'flex-start', marginTop: 8 }} />}
            {sample && (
              <Card style={{ marginTop: 28, padding: 20, borderRadius: 24 }} accessibilityLiveRegion="polite">
                <Txt w={700} s={12} c={C.mute}>مثال من منتجاتك</Txt>
                <Txt w={700} s={16} lh={28} style={{ marginTop: 8 }}>{sample.name}</Txt>
                <View style={[st.row, { gap: 12, marginTop: 16 }]}>
                  <View style={{ flex: 1, borderRadius: 16, backgroundColor: C.wash, padding: 16 }}><Txt s={13} c={C.mute}>تبيعه بـ</Txt><Txt w={900} s={20} style={{ marginTop: 4 }}>{iqd(price)}</Txt></View>
                  <View style={{ flex: 1, borderRadius: 16, backgroundColor: C.brandSoft, padding: 16 }}><Txt s={13} c={C.brandDeep}>ربحك</Txt><Txt w={900} s={20} c={C.brandDeep} style={{ marginTop: 4 }}>{iqd(price - sample.base)}</Txt></View>
                </View>
              </Card>
            )}
            <Nav back={<Back to={1} />} next={<Btn variant="ink" busy={busy} disabled={p < 1} title="التالي"
              onPress={() => run(async () => { await rpc('reseller_save_store', { p: { markup_type: 'percent', markup_value: p } }); await reload(); setStep(3) })} />} />
          </>}

          {step === 3 && <>
            <H t="اختر ما تبيعه" d="اخترنا لك الأكثر مبيعاً. أضف أو احذف ما تشاء، أو اعرض كل المنتجات." />
            <View style={[st.row, { justifyContent: 'space-between', marginTop: 24 }]}>
              <Txt w={700}>مقترحة لك</Txt>
              <Txt s={13} c={C.mute}>اخترت {num(picked?.size ?? 0)} منتجاً</Txt>
            </View>
            <View style={{ gap: 10, marginTop: 12 }}>{suggested.map((id) => byId.get(id)).filter(Boolean).map(choice)}</View>
            <Btn variant="outline" title={`أضف كل المنتجات (${num(rows.length)})`} onPress={() => setPicked(new Set(rows.map((r) => r.product_id)))} style={{ marginTop: 16 }} />
            {!browse ? <TextBtn title="تصفّح كل المنتجات واختر بنفسك" onPress={() => setBrowse(true)} style={{ alignSelf: 'center', marginTop: 8 }} />
              : cats.map(([cat, list]) => (
                <View key={cat} style={{ marginTop: 28 }}>
                  <Txt w={700} s={12} c={C.mute} style={{ marginBottom: 10 }}>{cat}</Txt>
                  <View style={{ gap: 10 }}>{list.map(choice)}</View>
                </View>
              ))}
          </>}

          {step === 4 && <>
            <H t="أين نحوّل أرباحك؟" d="أضف حساب زين كاش أو كي كارد، ونحوّل لك أرباحك عليه مباشرة." />
            <View style={{ marginTop: 28 }}>
              {acct === undefined ? <Skeleton h={160} r={24} />
                : acct && !editAcct ? (
                  <Card style={{ padding: 20, borderRadius: 24 }}>
                    <Txt w={700} s={12} c={C.mute}>حسابك</Txt>
                    <Txt w={700} s={17} style={{ marginTop: 8 }}>{METHOD[acct.method]} · {mask(acct.account_no)}</Txt>
                    <Txt c={C.ink2}>{acct.holder_name}</Txt>
                    <TextBtn s={14} title="تغيير" onPress={() => setEditAcct(true)} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
                  </Card>
                ) : <>
                  <AccountForm cur={acct} holder={me.name} label="حفظ والمتابعة" onSaved={async () => { setEditAcct(false); await loadAcct(); setStep(5) }} />
                  {acct && <Btn variant="quiet" title="إلغاء والإبقاء على حسابي" color={C.mute} onPress={() => setEditAcct(false)} style={{ marginTop: 12, backgroundColor: 'transparent' }} />}
                </>}
            </View>
            {acct && !editAcct ? <Nav back={<Back to={3} />} next={<Btn variant="ink" title="التالي" onPress={() => setStep(5)} />} />
              : <Btn variant="quiet" title="رجوع إلى المنتجات" color={C.mute} onPress={() => setStep(3)} style={{ marginTop: 16, backgroundColor: 'transparent' }} />}
          </>}

          {step === 5 && <>
            <H t="متجرك جاهز" d="راجعه ثم أرسله للموافقة. بعد الموافقة تشارك رابطك مع زبائنك." />
            <Card style={{ marginTop: 28, paddingHorizontal: 20, borderRadius: 24 }}>
              {[
                ['اسم المتجر', <Txt w={700} s={18}>{store.name}</Txt>],
                ['رابط المتجر', editSlug ? (
                  <View style={[st.row, { gap: 8, marginTop: 4 }]}>
                    <Input value={slug} onChangeText={(v) => setSlug(v.toLowerCase().replace(/[^a-z0-9-]/g, ''))} maxLength={30} autoFocus autoCapitalize="none" accessibilityLabel="الرابط" style={{ flex: 1 }} />
                    <Btn variant="ink" title="حفظ" busy={busy} style={{ paddingHorizontal: 20 }} onPress={() => run(async () => { await rpc('reseller_save_store', { p: { slug } }); await reload(); setEditSlug(false) })} />
                  </View>
                ) : (
                  <View style={[st.row, { gap: 12 }]}>
                    <Txt w={700} s={16} numberOfLines={1} style={{ flex: 1, writingDirection: 'ltr' }}>{storeUrl(store.slug).replace(/^https?:\/\//, '')}</Txt>
                    <TextBtn s={14} title="تعديل" onPress={() => { setSlug(store.slug); setEditSlug(true) }} />
                  </View>
                )],
                ['ربحك', <Txt w={700} s={18}>{store.markup_value}٪ على كل منتج</Txt>],
                ['المنتجات', <Txt w={700} s={18}>{num(picked?.size ?? 0)} منتجاً</Txt>],
                ['حساب الأرباح', <Txt w={700} s={18}>{acct ? `${METHOD[acct.method]} · ${mask(acct.account_no)}` : 'لم يُضف'}</Txt>],
              ].map(([k, v], i) => (
                <View key={k} style={[{ paddingVertical: 16 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                  <Txt w={700} s={12} c={C.mute}>{k}</Txt>
                  <View style={{ marginTop: 4 }}>{v}</View>
                </View>
              ))}
            </Card>
            <Txt s={13} lh={24} c={C.mute} style={{ marginTop: 16 }}>بعد الإرسال تضيف منتجاتك الخاصة إن أردت، ويراجعها فريقنا قبل ظهورها.</Txt>
            <Nav back={<Back to={4} />} next={<Btn busy={busy} disabled={!acct} title="أرسل للموافقة" onPress={() => run(async () => { await rpc('reseller_submit_store'); await reload() })} />} />
          </>}
        </View>
      </ScrollView>
      {footer}
    </View>
  )
}
