import type { Town } from './types.js'

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
const moneyFmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

export function formatDate(ms: number | null): string {
  return ms === null ? '—' : dateFmt.format(new Date(ms))
}

export function formatMoney(value: number | null): string {
  return value === null ? '—' : `${moneyFmt.format(value)} монет`
}

/** «был(а) N дн. назад» по метке lastOnline. */
export function lastOnlineLabel(ms: number | null): string {
  if (ms === null) return 'не заходил(а)'
  const days = Math.floor((Date.now() - ms) / 86_400_000)
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'вчера'
  return `${days} дн. назад`
}

export function homeBlockLabel(homeBlock: string | null): string {
  if (homeBlock === null) return '—'
  const [world = '—', x = '?', z = '?'] = homeBlock.split(',')
  return `${world.trim()}: ${x.trim()}, ${z.trim()}`
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few
  return many
}

export function residentsLabel(n: number): string {
  return `${n} ${plural(n, 'житель', 'жителя', 'жителей')}`
}

export function claimsLimit(town: Town): number {
  return town.purchasedBlocks + town.bonusBlocks
}

export const SITE_URL = 'https://site.nexland.cc'
export const SITE_LINK_URL = `${SITE_URL}/link`
