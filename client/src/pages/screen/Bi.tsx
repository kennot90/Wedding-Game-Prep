import { pick, t, type StringKey } from '../../../../shared/i18n'
import { languageTag, type I18nText, type Lang } from '../../../../shared/quiz'
import { useQuizLanguages } from '../../lang'
import { st, type ScreenKey } from './strings'

interface BiProps {
  className?: string
  layout?: 'stack' | 'inline'
}

export function Bi({ k, vars, ...rest }: BiProps & { k: ScreenKey; vars?: Record<string, string | number> }) {
  return <Pair translate={(lang) => st(lang, k, vars)} {...rest} />
}
export function BiShared({ k, vars, ...rest }: BiProps & { k: StringKey; vars?: Record<string, string | number> }) {
  return <Pair translate={(lang) => t(lang, k, vars)} {...rest} />
}
export function BiText({ text, ...rest }: BiProps & { text: I18nText }) {
  return <Pair translate={(lang) => pick(lang, text)} {...rest} />
}
function Pair({ translate, className = '', layout = 'stack' }: BiProps & { translate: (lang: Lang) => string }) {
  const [first, second] = useQuizLanguages()
  const primary = translate(first)
  const secondary = translate(second)
  return (
    <span className={`bi bi--${layout} ${className}`}>
      <span className="bi__en" lang={languageTag(first)}>
        {primary}
      </span>
      {secondary !== primary && (
        <span className="bi__zh" lang={languageTag(second)}>
          {secondary}
        </span>
      )}
    </span>
  )
}
