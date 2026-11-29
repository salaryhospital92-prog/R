import { SaveFormat, manipulateAsync } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/** يختار صورة من المعرض ويقصّها مربعاً بحجم size ويضغطها (كما يفعل squareImage على الويب). null إن ألغى. */
export async function pickSquare(size = 800, png = false) {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 })
  if (r.canceled) return null
  const a = r.assets[0], s = Math.min(a.width, a.height)
  const crop = s > 0 ? [{ crop: { originX: (a.width - s) / 2, originY: (a.height - s) / 2, width: s, height: s } }] : []
  const out = await manipulateAsync(a.uri, [...crop, { resize: { width: size, height: size } }], { compress: 0.86, format: png ? SaveFormat.PNG : SaveFormat.JPEG, base64: true })
  return Uint8Array.from(atob(out.base64), (c) => c.charCodeAt(0)).buffer
}
