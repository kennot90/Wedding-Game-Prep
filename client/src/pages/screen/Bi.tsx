import { t, type StringKey } from '../../../../shared/i18n'
import type { I18nText } from '../../../../shared/quiz'
import { st, type ScreenKey } from './strings'

interface BiProps {
  className?: string
  /** `stack` puts Chinese under English; `inline` separates them with a dot. */
  layout?: 'stack' | 'inline'
}

/** A screen string in both languages. */
export function Bi({ k, vars, ...rest }: BiProps & { k: ScreenKey; vars?: Record<string, string | number> }) {
  return <BiText text={{ en: st('en', k, vars), zh: st('zh', k, vars) }} {...rest} />
}

/** A string shared with the phone, from shared/i18n. */
export function BiShared({ k, vars, ...rest }: BiProps & { k: StringKey; vars?: Record<string, string | number> }) {
  return <BiText text={{ en: t('en', k, vars), zh: t('zh', k, vars) }} {...rest} />
}

/** Quiz content (prompt, option, answer label) in both languages. */
export function BiText({ text, className = '', layout = 'stack' }: BiProps & { text: I18nText }) {
  return (
    <span className={`bi bi--${layout} ${className}`}>
      <span className="bi__en" lang="en">
        {text.en}
      </span>
      {/* Same text in both (a number, a name) reads as a stutter, so show it once. */}
      {text.zh !== text.en && (
        <span className="bi__zh" lang="zh-Hans">
          {text.zh}
        </span>
      )}
    </span>
  )
}
