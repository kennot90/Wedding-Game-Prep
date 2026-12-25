import { MIN_HOST_PASSWORD_LENGTH } from '../../../shared/protocol'
import { useEffect, useRef, useState } from 'react'

const repo = 'https://github.com/kennot90/Wedding-Game-Prep'
const topics = {
  guide: 'Play a round',
  setup: 'Laptop setup',
  phones: 'Guest phones',
}
type Topic = keyof typeof topics

function initialTopic(): Topic {
  if (location.hash === '#setup') return 'setup'
  if (location.hash === '#phones') return 'phones'
  return 'guide'
}

export function Guide({ returnTo }: { returnTo: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [topic, setTopic] = useState<Topic>(initialTopic)
  useEffect(() => {
    const showGuide = () => {
      const hash = location.hash
      if (hash === '#guide' || hash === '#setup' || hash === '#phones') {
        setTopic(initialTopic())
        dialog.current?.showModal()
      } else {
        dialog.current?.close()
      }
    }
    showGuide()
    window.addEventListener('hashchange', showGuide)
    return () => window.removeEventListener('hashchange', showGuide)
  }, [])
  const clearGuideLink = () => {
    if (['#guide', '#setup', '#phones'].includes(location.hash)) {
      history.replaceState(history.state, '', '#' + returnTo)
    }
  }
  return (
    <>
      <button
        className="demo-host"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setTopic('phones')
          dialog.current?.showModal()
        }}
      >
        Host my wedding
      </button>
      <button className="demo-help" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span>How to use</span>
        <span>Guide</span>
      </button>
      <dialog className="demo-guide" onClose={clearGuideLink} ref={dialog} aria-labelledby="demo-guide-title">
        <header>
          <h2 id="demo-guide-title">How to use Wedding Prep</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close guide">
            ×
          </button>
        </header>
        <div className="guide-topics" role="group" aria-label="Choose a guide">
          {(['guide', 'setup', 'phones'] satisfies Topic[]).map((key) => (
            <button key={key} type="button" aria-pressed={topic === key} onClick={() => setTopic(key)}>
              {topics[key]}
            </button>
          ))}
        </div>
        <section key={topic}>
          {topic === 'guide' ? <PlayGuide /> : topic === 'setup' ? <SetupGuide /> : <PhonesGuide />}
        </section>
      </dialog>
    </>
  )
}

function PlayGuide() {
  return (
    <>
      <h3>Try the quiz in this tab</h3>
      <p>
        Play here without an account or Docker. To host your wedding, choose <b>Guest phones</b> above.
      </p>
      <ol>
        <li>
          Close this guide. Select <b>Start game</b> in Host controls to play as Alex.
        </li>
        <li>
          Tap the map near the Merlion in Singapore. Choose <b>Confirm</b>.
        </li>
        <li>
          Choose <b>Big screen</b> to see the answer. Return to <b>Guest</b> for the next question.
        </li>
        <li>
          To stop, choose <b>Host → Reset to lobby → Reset everything</b>. This clears scores and players.
        </li>
      </ol>
      <details>
        <summary>Choose languages</summary>
        <p>
          In the lobby, open <b>Host → Quiz</b>. Choose two languages, such as English and Spanish. Guests pick one of
          those two on their phones. The big screen shows both.
        </p>
        <p>
          Write each translation, choose <b>Save quiz</b>, then open <b>Guest</b> to try the language choices. Open{' '}
          <b>Big screen</b> to check the order.
        </p>
      </details>
      <details>
        <summary>Show your own photos</summary>
        <p>
          Open <b>Host → Slideshow</b> and choose <b>Start with my photos</b>. Each album is one slide. Give it a name
          such as “How we met” and add one to three photos. You can also add a translation of the title.
        </p>
        <p>
          Choose <b>+ Add album</b> for the next topic. Drag albums or use the arrows to change their order. Choose{' '}
          <b>Preview</b> beside an album to see that slide.
        </p>
        <p>
          Enter your names, date and venue. Select <b>Preview</b> to watch the welcome loop or jump to an album. Choose{' '}
          <b>Save slideshow</b> and open <b>Big screen</b> while the host is in <b>Welcome</b> mode. Switch to{' '}
          <b>Game lobby</b> to show the QR code. In this demo, scanning it opens a separate game.
        </p>
        <p>
          Demo photos stay in this tab until you refresh. Add them again on your live host page to save them on your
          server.
        </p>
      </details>
      <details>
        <summary>Write a question or plan tables</summary>
        <p>
          In the lobby, choose <b>Host → Quiz → Edit</b>. Edit each selected language and choose <b>Save quiz</b>. Use{' '}
          <b>All rounds → Export questions</b> to keep a private copy with answers. Add photos again when you host.
        </p>
        <p>
          In <b>Host → Seating</b>, drag Jordan Chen to chair 4 at Table 1. Choose <b>Find seat</b> and search for
          Jordan Chen. The gold dot marks the assigned seat.
        </p>
        <p>
          In <b>Seating → Room</b>, select Table 2 and drag it into place. Choose <b>Round</b> or <b>Rectangular</b> and
          use <b>Rotate</b> to set the angle. On a phone, press and hold before dragging.
        </p>
        <p>
          Choose <b>Save plan</b> below the floor plan to keep the layout and guest list. Use <b>Open plan</b> to bring
          them back. The file contains private notes.
        </p>
      </details>
      <aside>
        <b>{location.protocol === 'file:' ? 'You opened the standalone HTML file.' : 'Keep a copy of the demo'}</b>
        <p>
          Refreshing resets the demo. The file includes only the samples. Maps and place searches need internet access.
        </p>
        {location.protocol !== 'file:' && (
          <a href={location.pathname} download="Wedding Prep.html">
            Save standalone HTML
          </a>
        )}
      </aside>
    </>
  )
}

function SetupGuide() {
  return (
    <>
      <h3>Keep your work on one laptop</h3>
      <p>Docker Desktop runs the app on your computer. Keep the extracted folder to keep your work.</p>
      <ol>
        <li>
          Install Docker Desktop for{' '}
          <a target="_blank" rel="noreferrer" href="https://docs.docker.com/desktop/setup/install/mac-install/">
            Mac
          </a>{' '}
          or{' '}
          <a target="_blank" rel="noreferrer" href="https://docs.docker.com/desktop/setup/install/windows-install/">
            Windows
          </a>
          . Open Docker Desktop and wait until it says the engine is running.
        </li>
        <li>
          <a href={repo + '/archive/refs/heads/main.zip'}>Get the Wedding Prep ZIP</a>. On Mac, double-click the ZIP. On
          Windows, right-click it and choose <b>Extract All</b>.
        </li>
        <li>
          Open the extracted folder. Double-click <b>Start on Mac.command</b> or <b>Start on Windows.cmd</b>. Keep
          Docker Desktop open while the app starts.
        </li>
        <li>
          For laptop rehearsal, enter <b>wedding</b> or the password you set in <code>.env</code> and choose{' '}
          <b>Log in</b>. Before inviting guests, choose a private host password of at least {MIN_HOST_PASSWORD_LENGTH}{' '}
          characters. Open <b>How do I set or change my password?</b> on the host login page for instructions.
        </li>
      </ol>
      <aside>
        <b>Why does the address start with 127.0.0.1?</b>
        <p>
          It means this device. The number 3090 tells your browser which app to open. After the launcher finishes, use{' '}
          <code>http://127.0.0.1:3090/admin</code> on that laptop. Phones need a different address.
        </p>
        <a target="_blank" rel="noreferrer" href={repo + '#install-docker-desktop'}>
          Installation and troubleshooting
        </a>
      </aside>
    </>
  )
}

function PhonesGuide() {
  return (
    <>
      <h3>Play together on different phones</h3>
      <p>
        This demo runs in one tab. For the wedding, create a site where everyone joins the same game. You can do it from
        a browser without installing Docker.
      </p>
      <aside className="guide-host">
        <b>Host my wedding on Render</b>
        <p>
          Paid hosting with a 1 GB disk for your photos, quiz and seating plan. Review the{' '}
          <a href="https://render.com/pricing" target="_blank" rel="noreferrer">
            price
          </a>{' '}
          in your own account before approving. Billing continues until you delete the service and disk.
        </p>
        <a className="guide-deploy" href={'https://render.com/deploy?repo=' + repo} target="_blank" rel="noreferrer">
          Set up my wedding site ↗
        </a>
        <p>
          Set <code>ADMIN_PASSWORD</code> to a unique password of at least {MIN_HOST_PASSWORD_LENGTH} characters. When
          the service is live, add <code>/admin</code> to its address and sign in.
        </p>
        <a href={repo + '/blob/main/docs/HOSTING.md#host-my-wedding-on-render'} target="_blank" rel="noreferrer">
          Follow the setup guide
        </a>
      </aside>
      <p>
        Demo edits stay in this tab. Export your questions and seating plan before refreshing. Add photos again on your
        site.
      </p>
      <p>
        You can also{' '}
        <a target="_blank" rel="noreferrer" href={repo + '/blob/main/docs/PHONE-REHEARSAL.md'}>
          rehearse on private Wi-Fi
        </a>{' '}
        or ask a helper to{' '}
        <a
          target="_blank"
          rel="noreferrer"
          href={repo + '/blob/main/docs/HOSTING.md#for-the-person-setting-up-the-server'}
        >
          use your own server
        </a>
        .
      </p>
      <aside>
        <b>Test before the wedding</b>
        <p>
          Sign in at <code>/admin</code> on your own site. Choose <b>Game lobby → Open big screen window</b>. Scan the
          QR code on a phone, pick a language and enter a name.
        </p>
        <p>
          When the name appears under <b>Players</b>, choose <b>Start game</b>. Guests use <code>/play</code> for the
          quiz and <code>/seat</code> to find a table.
        </p>
      </aside>
    </>
  )
}
