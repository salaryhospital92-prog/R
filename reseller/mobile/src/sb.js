import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import { AppState } from 'react-native'

// نفس القاعدة ونفس الدوال التي تستعملها اللوحة على الويب. المفتاح علني بطبيعته (anon)، ويأتي من .env.local غير المتتبَّع.
export const API = process.env.EXPO_PUBLIC_API_URL
export const ANON = process.env.EXPO_PUBLIC_ANON_KEY
export const ROOT = (process.env.EXPO_PUBLIC_ROOT_DOMAIN || 'razq.store').toLowerCase()

export const sb = createClient(API, ANON, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'panel-auth' },
})
// تجديد الجلسة فقط والتطبيق ظاهر (توصية supabase للجوال)
AppState.addEventListener('change', (s) => (s === 'active' ? sb.auth.startAutoRefresh() : sb.auth.stopAutoRefresh()))

/** rpc يرمي عند الخطأ ويعيد البيانات */
export const rpc = async (fn, args) => {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw error
  return data
}
/** استعلام جدول يرمي عند الخطأ */
export const q = async (query) => {
  const { data, error } = await query
  if (error) throw error
  return data
}

export const storeUrl = (slug) => `https://${slug}.${ROOT}`
const pub = (bucket, path) => path && `${API}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`
export const logoUrl = (path) => pub('reseller-logos', path)
export const ownImageUrl = (path) => pub('reseller-products', path)
export const errText = (e) => (e?.code === 'P0001' && /[؀-ۿ]/.test(e.message || '') ? e.message : 'تعذّر الاتصال — تحقق من الإنترنت وحاول مرة أخرى')

/** نسبة → سعر كما تحسبه reseller_price: زيادة ثم تقريب لأعلى (لا أقل من الأساس) */
export const priceFor = (base, pct, round = 250) => Math.max(base, Math.ceil((base * (100 + pct)) / 100 / round) * round)
