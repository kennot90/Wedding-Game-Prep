// A short label for a guest's browser, such as "iPhone Safari 17" or "Android Chrome 131", for the night's log.

const APPS: [RegExp, string][] = [
  [/MicroMessenger/i, 'WeChat'],
  [/\bLine\//, 'LINE'],
  [/Instagram/, 'Instagram'],
  [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/WhatsApp/i, 'WhatsApp'],
  [/Telegram/i, 'Telegram'],
]

const BROWSERS: [RegExp, string][] = [
  [/CriOS\/(\d+)/, 'Chrome'],
  [/FxiOS\/(\d+)/, 'Firefox'],
  [/EdgiOS\/(\d+)|EdgA?\/(\d+)/, 'Edge'],
  [/SamsungBrowser\/(\d+)/, 'Samsung'],
  [/OPR\/(\d+)|OPiOS\/(\d+)/, 'Opera'],
  [/Firefox\/(\d+)/, 'Firefox'],
  [/Chrome\/(\d+)/, 'Chrome'],
  [/Version\/(\d+).*Safari\//, 'Safari'],
]

function device(ua: string): string {
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Linux/.test(ua)) return 'Linux'
  return 'Other'
}

export function shortAgent(ua: string | undefined): string {
  if (!ua) return 'unknown browser'
  const where = device(ua)
  const app = APPS.find(([re]) => re.test(ua))
  if (app) return `${where} ${app[1]}`
  for (const [re, name] of BROWSERS) {
    const m = ua.match(re)
    if (m) {
      const version = m.slice(1).find((v) => v !== undefined)
      return `${where} ${name}${version ? ` ${version}` : ''}`
    }
  }
  // iOS web views (a QR scanner app, an in-app browser we do not know) have no Safari/ token.
  if (/AppleWebKit/.test(ua) && (where === 'iPhone' || where === 'iPad')) return `${where} web view`
  return `${where} browser`
}
