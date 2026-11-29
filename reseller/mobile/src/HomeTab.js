import * as Clipboard from 'expo-clipboard'
import { useEffect, useState } from 'react'
import { Linking, Pressable, Share, View } from 'react-native'
import { iqd } from '../../src/lib/format'
import { STATUS } from './Orders'
import { errText, rpc, storeUrl } from './sb'
import { C } from './theme'
import { Badge, Btn, Card, Notice, Skeleton, TextBtn, Txt, st } from './ui'

export default function HomeTab({ store, reload, flash, go }) {
  const [bal, setBal] = useState(null)
  const [orders, setOrders] = useState(null)
  const [busy, setBusy] = useState(false)
  const url = storeUrl(store.slug)

  useEffect(() => {
    rpc('reseller_balance').then(setBal).catch(() => {})
    rpc('reseller_my_orders', { p_limit: 3 }).then(setOrders).catch(() => setOrders([]))
  }, [])
  // بانتظار الموافقة: نفحص كل 20 ثانية فيتحول المتجر وحده عند التفعيل
  useEffect(() => {
    if (store.status !== 'pending') return
    const t = setInterval(reload, 20000)
    return () => clearInterval(t)
  }, [store.status, reload])

  const wa = () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${store.name}\n${url}`)}`)
  const resubmit = async () => {
    setBusy(true)
    try { await rpc('reseller_submit_store'); await reload(); flash('أُرسل للمراجعة') } catch (e) { flash(errText(e)) } finally { setBusy(false) }
  }
  const pill = (title, onPress, light) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flex: 1, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? '#fff' : 'rgba(255,255,255,.1)' }}>
      <Txt w={700} s={14} c={light ? C.ink : '#fff'}>{title}</Txt>
    </Pressable>
  )

  return (
    <View style={{ gap: 28 }}>
      {store.status === 'pending' && (
        <Card style={{ padding: 24, borderRadius: 24 }}>
          <Badge tone="warn">قيد المراجعة</Badge>
          <Txt w={900} s={22} lh={32} style={{ marginTop: 12 }}>نراجع متجرك الآن</Txt>
          <Txt c={C.ink2} lh={28} style={{ marginTop: 8 }}>سيعمل رابطك فور الموافقة. في هذه الأثناء اضبط أسعارك وأضف منتجاتك الخاصة إن أردت.</Txt>
          <Btn variant="quiet" title="ضبط المنتجات والأسعار" onPress={() => go('products')} style={{ marginTop: 20 }} />
        </Card>
      )}
      {store.status === 'rejected' && (
        <View style={{ gap: 12 }}>
          <Notice tone="bad" title="لم تتم الموافقة على متجرك">{store.status_reason || 'راجع اسم المتجر وشعاره من الإعدادات ثم أعد الإرسال.'}</Notice>
          <Btn variant="ink" busy={busy} title="إعادة الإرسال للمراجعة" onPress={resubmit} />
        </View>
      )}
      {store.status === 'active' && (
        <View style={{ borderRadius: 24, backgroundColor: C.ink, padding: 24 }}>
          <Txt w={700} s={13} c="rgba(255,255,255,.6)">رابط متجرك</Txt>
          <Txt w={800} s={19} c="#fff" selectable style={{ marginTop: 6, writingDirection: 'ltr' }}>{url.replace(/^https?:\/\//, '')}</Txt>
          <View style={[st.row, { gap: 8, marginTop: 20 }]}>
            {pill('نسخ', async () => { await Clipboard.setStringAsync(url); flash('نُسخ الرابط') })}
            {pill('واتساب', wa)}
            {pill('مشاركة', () => Share.share({ message: `${store.name}\n${url}`, url, title: store.name }).catch(() => {}), true)}
          </View>
        </View>
      )}

      {bal && (
        <View style={[st.row, { gap: 12 }]}>
          {[['متاح للاستلام', bal.available, true], ['قيد الانتظار', bal.pending + bal.held]].map(([t, v, main]) => (
            <Pressable key={t} onPress={() => go('money')} style={{ flex: 1 }}>
              <Card style={{ padding: 20 }}><Txt s={13} c={C.mute}>{t}</Txt><Txt w={900} s={22} c={main ? C.brandDeep : C.ink} style={{ marginTop: 4 }}>{iqd(v)}</Txt></Card>
            </Pressable>
          ))}
        </View>
      )}

      <View>
        <View style={[st.row, { justifyContent: 'space-between', marginBottom: 12 }]}>
          <Txt w={800} s={17}>آخر الطلبات</Txt>
          <TextBtn title="عرض الكل" s={14} onPress={() => go('orders')} />
        </View>
        {orders === null ? <Skeleton h={80} /> : orders.length === 0 ? (
          <Card style={{ padding: 24 }}><Txt c={C.ink2} lh={28} center>لا طلبات بعد. شارك رابط متجرك مع أصدقائك وزبائنك لتبدأ.</Txt></Card>
        ) : (
          <Card style={{ paddingHorizontal: 20 }}>
            {orders.map((o, i) => (
              <View key={o.order_id} style={[st.row, { justifyContent: 'space-between', gap: 12, paddingVertical: 16 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt numberOfLines={1}><Txt w={800}>#{o.order_number}</Txt><Txt c={C.ink2}> · {o.customer_name}</Txt></Txt>
                  <Badge tone={STATUS[o.status]?.[1]}>{STATUS[o.status]?.[0] ?? o.status}</Badge>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Txt w={800}>{iqd(o.subtotal)}</Txt>
                  <Txt w={700} s={13} c={C.brandDeep}>ربحك {iqd(o.profit)}</Txt>
                </View>
              </View>
            ))}
          </Card>
        )}
      </View>
    </View>
  )
}
