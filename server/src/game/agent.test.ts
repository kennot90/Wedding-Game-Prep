import { describe, expect, it } from 'vitest'
import { shortAgent } from './agent'

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.54 Mobile/15E148 Safari/604.1'
const IPHONE_WECHAT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49(0x18003129) NetType/WIFI Language/zh_CN'
const IPHONE_WEBVIEW =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const ANDROID_SAMSUNG =
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36'
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'

describe('shortAgent', () => {
  it('names iPhone Safari with its major version', () => {
    expect(shortAgent(IPHONE_SAFARI)).toBe('iPhone Safari 17')
  })
  it('tells Chrome on iPhone apart from Safari', () => {
    expect(shortAgent(IPHONE_CHROME)).toBe('iPhone Chrome 126')
  })
  it('names in-app browsers and bare web views', () => {
    expect(shortAgent(IPHONE_WECHAT)).toBe('iPhone WeChat')
    expect(shortAgent(IPHONE_WEBVIEW)).toBe('iPhone web view')
  })
  it('names Android browsers, Samsung before the Chrome it embeds', () => {
    expect(shortAgent(ANDROID_CHROME)).toBe('Android Chrome 131')
    expect(shortAgent(ANDROID_SAMSUNG)).toBe('Android Samsung 25')
  })
  it('handles desktop and a missing header', () => {
    expect(shortAgent(MAC_SAFARI)).toBe('Mac Safari 18')
    expect(shortAgent(undefined)).toBe('unknown browser')
  })
})
