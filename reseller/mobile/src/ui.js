import { useEffect, useRef } from 'react'
import { ActivityIndicator, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C, FONTS, shadow } from './theme'

// مكوّنات اللوحة: نفس لغة التصميم على الويب (src/ui.jsx) بمكوّنات React Native

/** نص بخط تجوال. w: الوزن، s: الحجم، c: اللون */
export const Txt = ({ w = 400, s = 15, c = C.ink, lh, center, style, ...p }) => (
  <Text {...p} style={[{ fontFamily: FONTS[w], fontSize: s, color: c, lineHeight: lh ?? Math.round(s * 1.6) }, center && { textAlign: 'center' }, style]} />
)

const BTN = {
  primary: [C.brand, '#fff'], ink: [C.ink, '#fff'], quiet: [C.wash, C.ink], outline: [C.card, C.ink], white: ['#fff', C.ink], soft: [C.brandSoft, C.brand],
}
export const Btn = ({ title, onPress, variant = 'primary', disabled, busy, style, small, s, color }) => {
  const [bg, fg0] = disabled ? [C.wash, C.mute] : BTN[variant]
  const fg = (!disabled && color) || fg0
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [st.btn, small && { minHeight: 44, borderRadius: 14 }, { backgroundColor: bg, transform: [{ scale: pressed ? 0.985 : 1 }] },
        variant === 'outline' && { borderWidth: 1, borderColor: C.line }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Txt w={700} s={s ?? (small ? 14 : 16)} c={fg} center>{title}</Txt>}
    </Pressable>
  )
}
/** رابط نصي بخط تحته */
export const TextBtn = ({ title, onPress, c = C.ink, s = 15, style }) => (
  <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={[{ minHeight: 44, justifyContent: 'center' }, style]}>
    <Txt w={700} s={s} c={c} style={{ textDecorationLine: 'underline' }}>{title}</Txt>
  </Pressable>
)

export const Input = ({ style, big, invalid, ...p }) => (
  <TextInput placeholderTextColor={C.mute} {...p}
    style={[st.input, big && { minHeight: 64, fontSize: 26, fontFamily: FONTS[900] }, invalid && { borderColor: C.bad }, p.multiline && { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }, style]} />
)
export const Field = ({ label, hint, error, children, style }) => (
  <View style={style}>
    <Txt w={700} s={14} c={C.ink2} style={{ marginBottom: 8 }}>{label}</Txt>
    {children}
    {error ? <Txt w={500} s={14} c={C.bad} style={{ marginTop: 8 }}>{error}</Txt> : hint ? <Txt s={13} c={C.mute} lh={20} style={{ marginTop: 8 }}>{hint}</Txt> : null}
  </View>
)

/** تنبيه بشريط لون جانبي بلا أيقونة */
export const Notice = ({ tone = 'warn', title, children, style }) => {
  const [bar, bg] = { ok: [C.ok, '#eef7f1'], info: [C.ink2, C.wash], warn: [C.warn, '#fbf5e9'], bad: [C.bad, C.badWash] }[tone]
  return (
    <View accessibilityRole={tone === 'bad' || tone === 'warn' ? 'alert' : undefined} style={[st.notice, { backgroundColor: bg, borderStartColor: bar }, style]}>
      {title && <Txt w={700}>{title}</Txt>}
      {typeof children === 'string' ? <Txt c={C.ink2} lh={24}>{children}</Txt> : children}
    </View>
  )
}

export const Badge = ({ tone = 'mute', children }) => {
  const [bg, fg] = { ok: [C.okSoft, C.ok], warn: [C.warnSoft, C.warn], bad: [C.badSoft, C.bad], brand: [C.brandSoft, C.brandDeep], mute: [C.wash, C.ink2] }[tone] ?? [C.wash, C.ink2]
  return <View style={[st.badge, { backgroundColor: bg }]}><Txt w={700} s={12} c={fg} lh={18}>{children}</Txt></View>
}

export const Card = ({ style, children, ...p }) => <View {...p} style={[st.card, style]}>{children}</View>

/** شريط اختيار من خيارين أو أكثر (تبويبات صغيرة) */
export const Segmented = ({ items, value, onChange, style }) => (
  <View accessibilityRole="tablist" style={[st.seg, style]}>
    {items.map(([k, label]) => {
      const on = value === k
      return (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(k)} style={[st.segItem, on && st.segOn]}>
          <Txt w={on ? 700 : 500} c={on ? C.ink : C.mute} center>{label}</Txt>
        </Pressable>
      )
    })}
  </View>
)

export const Chip = ({ on, label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
    style={[st.chip, on ? { backgroundColor: C.ink } : { backgroundColor: C.card, borderWidth: 1, borderColor: C.line }]}>
    <Txt w={on ? 700 : 500} s={14} c={on ? '#fff' : C.ink2}>{label}</Txt>
  </Pressable>
)

/** هيكل تحميل نابض */
export const Skeleton = ({ h = 80, r = 20, style }) => {
  const a = useRef(new Animated.Value(1)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }), Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' })]))
    loop.start(); return () => loop.stop()
  }, [a])
  return <Animated.View style={[{ height: h, borderRadius: r, backgroundColor: C.wash, opacity: a }, style]} />
}
export const Skeletons = ({ n = 3, h = 80 }) => <View style={{ gap: 12 }}>{Array.from({ length: n }, (_, i) => <Skeleton key={i} h={h} />)}</View>

/** لوح سفلي (حوار) */
export const Sheet = ({ title, onClose, children }) => {
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="إغلاق" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(23,22,26,.4)' }]} />
        <View style={[st.sheet, { paddingBottom: Math.max(16, insets.bottom) }]}>
          <View style={st.grab} />
          <View style={[st.row, { justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, gap: 12 }]}>
            <Txt w={800} s={20} lh={32} style={{ flex: 1 }}>{title}</Txt>
            <TextBtn title="إغلاق" c={C.mute} onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/** شاشة حالة كاملة: عنوان كبير ونص هادئ وإجراء */
export const StateScreen = ({ title, text, action }) => (
  <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 32, backgroundColor: C.paper }}>
    <Txt w={900} s={26} lh={40} center>{title}</Txt>
    {text && <Txt s={16} lh={28} c={C.ink2} center style={{ marginTop: 12 }}>{text}</Txt>}
    {action && <View style={{ marginTop: 32 }}>{action}</View>}
  </View>
)

/** سطر مفتاح/قيمة */
export const Line = ({ k, v, bold, style }) => (
  <View style={[st.row, { justifyContent: 'space-between', gap: 12 }, style]}>
    <Txt w={bold ? 700 : 400} c={bold ? C.ink : C.ink2} style={{ flexShrink: 1 }}>{k}</Txt>
    <Txt w={bold ? 700 : 400} c={bold ? C.ink : C.ink2}>{v}</Txt>
  </View>
)

export const initial = (name) => [...String(name ?? '').replace(/^ال(?=.)/, '')][0] ?? ''

export const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  btn: { minHeight: 52, borderRadius: 16, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 52, borderRadius: 16, backgroundColor: C.wash, paddingHorizontal: 16, fontSize: 16, fontFamily: FONTS[400], color: C.ink, borderWidth: 1, borderColor: 'transparent' },
  notice: { borderRadius: 16, borderStartWidth: 4, padding: 16, gap: 2 },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  card: { backgroundColor: C.card, borderRadius: 22, ...shadow },
  seg: { flexDirection: 'row', backgroundColor: C.wash, borderRadius: 16, padding: 4 },
  segItem: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.card, ...shadow },
  chip: { minHeight: 44, borderRadius: 999, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12, maxHeight: '92%' },
  grab: { alignSelf: 'center', width: 40, height: 6, borderRadius: 3, backgroundColor: C.line, marginBottom: 16 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.line },
})
