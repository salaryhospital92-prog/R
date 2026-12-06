import Feather from '@expo/vector-icons/Feather'
import { useState } from 'react'
import { Linking, Modal, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { sb } from './sb'
import { C } from './theme'
import { Txt, st } from './ui'

export const PRIVACY_URL = 'https://app.razq.store/privacy.html'
export const SUPPORT = (process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP || '').replace(/\D/g, '')

/**
 * هيكل لوحتي البائع والتاجر: رأس بزر القائمة، قائمة جانبية، أزرار سفلية.
 * tabs: [[id, label, icon]]، menu: [[icon, label, onPress]] تُضاف إليها المساعدة والخصوصية وحذف الحساب والخروج.
 */
export default function Shell({ avatar, title, subtitle, tabs, tab, onTab, menu = [], onDelete, onRefresh, scrollKey, overlay, children }) {
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const [pulling, setPulling] = useState(false)
  const items = [
    ...menu,
    ...(SUPPORT ? [['message-circle', 'مساعدة عبر واتساب', () => Linking.openURL(`https://wa.me/${SUPPORT}`)]] : []),
    ['shield', 'سياسة الخصوصية', () => Linking.openURL(PRIVACY_URL)],
    ['trash-2', 'حذف الحساب', onDelete, C.bad],
    ['log-out', 'خروج', () => sb.auth.signOut()],
  ]
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={[st.row, { gap: 12, paddingHorizontal: 16, paddingBottom: 12, paddingTop: insets.top + 12 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="القائمة" onPress={() => setOpen(true)} hitSlop={8}
          style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>
          <Feather name="menu" size={22} color={C.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt w={800} s={17} lh={24} numberOfLines={1}>{title}</Txt>
          <Txt s={12} c={C.mute} lh={18} numberOfLines={1}>{subtitle}</Txt>
        </View>
        {avatar}
      </View>

      <ScrollView key={scrollKey} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 120 + insets.bottom, gap: 16 }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={C.brand} colors={[C.brand]}
          onRefresh={async () => { setPulling(true); await onRefresh(); setPulling(false) }} />}>
        {children}
      </ScrollView>

      {overlay}
      <View accessibilityRole="tablist" style={{ position: 'absolute', start: 0, end: 0, bottom: 0, flexDirection: 'row', paddingHorizontal: 8, paddingTop: 6, paddingBottom: Math.max(10, insets.bottom),
        backgroundColor: 'rgba(255,255,255,.96)', borderTopWidth: 1, borderTopColor: C.line }}>
        {tabs.map(([id, label, icon]) => {
          const on = tab === id
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => onTab(id)}
              style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Feather name={icon} size={22} color={on ? C.brand : C.mute} />
              <Txt w={on ? 700 : 500} s={12} lh={18} c={on ? C.ink : C.mute}>{label}</Txt>
            </Pressable>
          )
        })}
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ width: '82%', maxWidth: 340, backgroundColor: C.paper, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 16, paddingHorizontal: 12 }}>
            <View style={{ paddingHorizontal: 12, marginBottom: 16 }}>
              <Txt w={900} s={20} lh={28} numberOfLines={1}>{title}</Txt>
              <Txt s={13} c={C.mute} numberOfLines={1}>{subtitle}</Txt>
            </View>
            <ScrollView>
              {items.map(([icon, label, run, color = C.ink], i) => (
                <Pressable key={label} accessibilityRole="button" onPress={() => { setOpen(false); run?.() }}
                  style={({ pressed }) => [st.row, { gap: 14, minHeight: 52, paddingHorizontal: 12, borderRadius: 14 }, pressed && { backgroundColor: C.card },
                    i === menu.length && { marginTop: 12, borderTopWidth: 1, borderTopColor: C.line }]}>
                  <Feather name={icon} size={20} color={color} />
                  <Txt w={600} s={16} c={color}>{label}</Txt>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <Pressable accessibilityLabel="إغلاق القائمة" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(23,22,26,.45)' }} />
        </View>
      </Modal>
    </View>
  )
}
