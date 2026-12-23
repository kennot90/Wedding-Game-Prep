import { Link } from 'react-router-dom'
import { useLang } from '../lang'

export function NotFound() {
  const { lang } = useLang()
  return (
    <main className="not-found">
      <h1>{lang === 'zh' ? '找不到此页面' : 'Page not found'}</h1>
      <Link to="/play">{lang === 'zh' ? '去玩游戏' : 'Go to the game'}</Link>
    </main>
  )
}
