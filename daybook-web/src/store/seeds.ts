import type { Account, Category, Settings } from '../types'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: '餐饮', icon: '🍜', color: '#f97316', sort: 1 },
  { id: 'cat_drink', name: '奶茶咖啡', icon: '🧋', color: '#ec4899', sort: 2 },
  { id: 'cat_takeout', name: '外卖', icon: '🛵', color: '#22c55e', sort: 3 },
  { id: 'cat_transit', name: '交通', icon: '🚌', color: '#3b82f6', sort: 4 },
  { id: 'cat_shopping', name: '购物', icon: '🛍️', color: '#8b5cf6', sort: 5 },
  { id: 'cat_daily', name: '日用', icon: '🧺', color: '#14b8a6', sort: 6 },
  { id: 'cat_grocery', name: '生鲜水果', icon: '🍎', color: '#84cc16', sort: 7 },
  { id: 'cat_home', name: '居住水电', icon: '🏠', color: '#f59e0b', sort: 8 },
  { id: 'cat_telco', name: '通讯', icon: '📱', color: '#06b6d4', sort: 9 },
  { id: 'cat_fun', name: '娱乐', icon: '🎮', color: '#a855f7', sort: 10 },
  { id: 'cat_health', name: '医疗', icon: '💊', color: '#ef4444', sort: 11 },
  { id: 'cat_travel', name: '旅行', icon: '✈️', color: '#0ea5e9', sort: 12 },
  { id: 'cat_gift', name: '人情往来', icon: '🧧', color: '#e11d48', sort: 13 },
  { id: 'cat_other', name: '其他', icon: '📦', color: '#64748b', sort: 14 },
]

export const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'acc_cash', name: '现金', kind: 'cash' },
  { id: 'acc_wechat', name: '微信支付', kind: 'wallet' },
  { id: 'acc_alipay', name: '支付宝', kind: 'wallet' },
  { id: 'acc_card', name: '银行卡', kind: 'card' },
]

export const DEFAULT_SETTINGS: Settings = {
  lang: 'zh-CN',
  currency: 'CNY',
  theme: 'auto',
  budgetCents: null,
  reminderEnabled: false,
  reminderTime: '21:30',
  reminderSmart: true,
  weeklySummaryEnabled: false,
  weeklySummaryTime: '20:00',
  weeklySummaryDay: 0,
  haptics: true,
  pinHash: null,
  pinSalt: null,
  onboarded: false,
  budgetAlerted: {},
}

export const CURRENCIES: { code: string; symbol: string; name: string; nameEn: string }[] = [
  { code: 'CNY', symbol: '¥', name: '人民币', nameEn: 'Chinese Yuan' },
  { code: 'USD', symbol: '$', name: '美元', nameEn: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: '欧元', nameEn: 'Euro' },
  { code: 'JPY', symbol: '¥', name: '日元', nameEn: 'Japanese Yen' },
  { code: 'GBP', symbol: '£', name: '英镑', nameEn: 'British Pound' },
  { code: 'HKD', symbol: 'HK$', name: '港币', nameEn: 'Hong Kong Dollar' },
  { code: 'SGD', symbol: 'S$', name: '新加坡元', nameEn: 'Singapore Dollar' },
  { code: 'AUD', symbol: 'A$', name: '澳元', nameEn: 'Australian Dollar' },
]

export const CATEGORY_COLORS = [
  '#f97316', '#ec4899', '#22c55e', '#3b82f6', '#8b5cf6', '#14b8a6',
  '#84cc16', '#f59e0b', '#06b6d4', '#a855f7', '#ef4444', '#0ea5e9',
  '#e11d48', '#64748b',
]

export const CATEGORY_EMOJIS = [
  '🍜', '🧋', '🛵', '🚌', '🛍️', '🧺', '🍎', '🏠', '📱', '🎮', '💊', '✈️', '🧧', '📦',
  '☕', '🍺', '🚕', '🚇', '⛽', '🚗', '🎬', '🎵', '📚', '🐱', '🐶', '👶', '💅', '🏋️', '🏀',
  '🎁', '💐', '💊', '🥗', '🍰', '🍿', '🧾', '🔧', '💻', '🎧', '🚬', '🧻',
]
