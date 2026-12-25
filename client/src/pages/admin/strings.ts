import { MIN_HOST_PASSWORD_LENGTH } from '../../../../shared/protocol'

// Host-facing text for /admin. English only: the host and helpers read English (per the admin brief).

export const s = {
  pageTitle: 'Host controls',
  sampleData: 'Sample data',
  loadingSample: 'Loading sample data…',

  // Login
  loginTitle: 'Host login',
  loginLead: 'Keep your host password private. Guests only need the room code.',
  passwordHelp: 'How do I set or change my password?',
  chooseSetup: 'Choose your setup',
  passwordReminder: `Before inviting guests, choose a unique password of at least ${MIN_HOST_PASSWORD_LENGTH} characters. Restarting disconnects guests.`,
  passwordSetup: [
    [
      'Laptop rehearsal',
      'Open or create .env in the Wedding Prep folder. Add your password after ADMIN_PASSWORD=, save and reopen the launcher.',
    ],
    [
      'Private Wi-Fi',
      'Change HOST_PASSWORD in wifi.env and repeat the Wi-Fi setup command. Use a temporary password here.',
    ],
    ['Docker server', 'Change ADMIN_PASSWORD in the server’s .env file and rerun the Docker Compose setup command.'],
    ['Render', 'Open your service’s Environment settings, update ADMIN_PASSWORD, then save and redeploy.'],
  ],
  passwordLabel: 'Password',
  loginButton: 'Log in',
  loggingIn: 'Checking…',
  errWrongPassword: 'That password is not right. Try again.',
  errLocked: 'Too many wrong tries. Wait one minute, then try again.',
  errNoServer: "Can't reach the game server. Check the connection and try again.",
  errSessionEnded: 'Your login ended (the server may have restarted). Please log in again.',

  // Connection
  connLive: 'Connected',
  connReconnecting: 'Reconnecting…',
  connWaiting: 'Waiting for the game…',
  connFixture: import.meta.env.MODE === 'pages' ? 'Demo · resets on refresh' : 'Sample data (not live)',
  logout: 'Log out',

  // Status header
  room: 'Room',
  round: 'Round',
  roundOf: '{n} / {total}',
  practiceOf: 'Practice {n} of {total}',
  practiceStat: 'Practice',
  notStarted: 'Not yet',
  finished: 'Finished',
  timeLeft: 'Time left',
  answered: 'Answered',
  players: 'Players',
  online: 'Online',

  // Phases
  phaseLobby: 'Lobby',
  phaseQuestion: 'Question live',
  phasePaused: 'Paused',
  phaseReveal: 'Answer shown',
  phaseLeaderboard: 'Leaderboard',
  phasePodium: 'Podium',
  phaseBreak: 'Photo break',

  // Primary actions
  startGame: 'Start game',
  endQuestion: 'End question now',
  showLeaderboard: 'Show leaderboard',
  nextQuestion: 'Next question',
  finalPodium: 'Final podium',
  revealPlace1: 'Reveal 1st place',
  revealPlace2: 'Reveal 2nd place',
  revealPlace3: 'Reveal 3rd place',
  revealPlace4: 'Reveal 4th place',
  revealPlace5: 'Reveal 5th place',
  gameOver: 'Game over. All places revealed.',
  pause: 'Pause timer',
  resume: 'Resume timer',
  pauseAuto: 'Pause',
  resumeAuto: 'Resume',
  startBreak: 'Start photo break',

  // Hints under the primary button
  hintLobby:
    import.meta.env.MODE === 'pages'
      ? 'Start game to play as Alex, or choose Guest above to join with your own name.'
      : 'Guests are joining. Start when everyone is in.',
  hintQuestion: 'The answer shows by itself once everyone has answered, or when time runs out.',
  hintPaused: 'The timer is paused. Guests cannot answer until you resume.',
  hintReveal: 'The answer is on the big screen.',
  hintLeaderboard: 'Scores are on the big screen.',
  hintLeaderboardLast: 'That was the last question.',
  hintPracticeOver: 'Practice is over. Scores start from 0 with the next question.',
  hintPodium: 'Build the suspense: reveal one place at a time. {n} of {total} places revealed.',
  hintBreak: 'Your photos are on the big screen. The emcee can talk over them.',
  hintDone: 'Thank the guests! Reset to the lobby only if you want to play again.',

  // Confirmations
  cancel: 'Cancel',
  confirmStartEmptyTitle: 'Start with no players?',
  confirmStartEmptyBody: 'Nobody has joined yet. Guests who join later can still play.',
  confirmStartEmptyOk: 'Start anyway',
  confirmEndQuestionTitle: 'End this question now?',
  confirmEndQuestionBody: '{n} online guests have not answered yet. Their unconfirmed pins still count.',
  confirmEndQuestionOk: 'End question',
  confirmRedoTitle: 'Redo this question?',
  confirmRedoBody: "Everyone's answers and points for this question are thrown away and the timer starts again.",
  confirmRedoOk: 'Redo question',
  confirmEndGameTitle: 'End the game now?',
  confirmEndGameBody: 'This skips every remaining question and jumps straight to the podium.',
  confirmEndGameOk: 'End game',
  confirmResetTitle: 'Reset to the lobby?',
  confirmResetBody:
    'All scores are cleared and the game goes back to the lobby. Guests still on the page are asked for their name again. This cannot be undone.',
  confirmResetOk: 'Reset everything',
  confirmClearTitle: 'Clear the player list?',
  confirmClearBody: 'Everyone is removed from the list. Guests still on the page are asked for their name again.',
  confirmClearOk: 'Clear list',
  confirmKickTitle: 'Remove {name}?',
  confirmKickBody: '{name} leaves the game and cannot rejoin from that phone.',
  confirmKickOk: 'Remove player',

  // Secondary actions
  moreActions: 'Other actions',
  redo: 'Redo question',
  endGame: 'End game',
  reset: 'Reset to lobby',
  clearPlayers: 'Clear player list',

  // Feedback
  sending: 'Sending…',
  done: 'Done: {what}',
  failed: '{what} failed: {error}',
  timedOut: 'no reply from the server',
  errInvalidPhase: 'the game had already moved on',
  errUnauthorized: 'your login has ended, reload the page',
  errPlayerNotFound: 'that player has already left',
  errInPractice: 'the game cannot end during practice; use “Reset to lobby” instead',
  tooLateToEnd: 'Time is up: the answer is showing by itself.',
  offline: 'Not connected. Wait for “Connected” and try again.',
  fixtureSent: 'Sample data: “{what}” was not sent anywhere.',
  dismiss: 'Dismiss',
  movedOn: 'The game moved on before you confirmed, so nothing was sent.',
  nextStep: 'Next step',
  timerPausedBanner: 'Timer paused',
  autoPausedBanner: 'Auto-run paused',

  // Question panel
  questionTitle: 'Question',
  nowShowing: 'Now',
  upNext: 'Up next',
  doneBadge: 'Done',
  kindMap: 'Map pin',
  kindChoice: 'Multiple choice',
  kindMapShort: 'Map',
  kindChoiceShort: 'Choice',
  seconds: '{n}s',
  pointsMax: '{n} pts',
  answerIs: 'Answer: {label}',
  noQuestionYet: 'The first question appears when you start the game.',
  allQuestionsDone: 'All questions are done.',
  runOrder: 'Run order',
  practiceBadge: 'Practice',
  practiceShort: 'P{n}',
  roundShort: '{n}',
  previewRound: 'Q{n}',

  // Roster
  rosterTitle: 'Players',
  rosterCount: '{shown} of {total}',
  searchPlaceholder: 'Search players…',
  searchLabel: 'Search players',
  colRank: '#',
  colName: 'Name',
  colLang: 'Lang',
  colScore: 'Score',
  colAnswered: 'Answered',
  kick: 'Remove',
  noPlayers:
    import.meta.env.MODE === 'pages'
      ? 'Try a round on your own. Switch between Guest, Host and Big screen to follow the same game.'
      : 'No players yet. Share the join link or show the big screen QR code.',
  noMatches: 'No player matches “{q}”.',
  isOnline: 'online',
  isOffline: 'offline',
  hasAnswered: 'answered',
  notAnswered: 'not answered',

  // Links
  linksTitle: 'Big screen and join link',
  openScreen: 'Open big screen window',
  openScreenHint: 'Drag the new window to the projector, then press Ctrl+Cmd+F for full screen.',
  laptopOnly: 'This QR code works on this laptop only. For phones, follow the Wi-Fi or hosting guide in the kit.',
  tryGuest: 'Try the guest view on this laptop',
  copyJoin: 'Copy join link',
  copied: 'Copied!',
  copyFailed: 'Copy failed. Select the link and copy it by hand.',

  // Big screen mode
  screenTitle: 'Big screen',
  screenWelcome: 'Welcome',
  screenLobby: 'Game lobby',
  screenPodium: 'Podium',
  screenGame: 'Game',
  showWelcome: 'Show welcome',
  showGame: 'Show game',
  screenHintWelcome:
    import.meta.env.MODE === 'pages'
      ? 'Choose Big screen above to preview the welcome slideshow.'
      : 'Guests see your photos. They cannot see the join code yet.',
  screenHintLobby:
    import.meta.env.MODE === 'pages'
      ? 'Choose Big screen above to preview the lobby. Scanning the demo QR code opens a separate game.'
      : 'Guests see the join QR code and can join the quiz now.',
  screenHintPodium: 'The podium is on the big screen. Switch to Welcome to show your photos again.',
  screenHintWelcomeAfter: 'Your photos are back on the big screen.',
  screenHintPlaying: 'The game is on the big screen. Welcome comes back in the lobby or after the podium.',

  // Auto-run
  autoTitle: 'Auto-run',
  autoOn: 'On',
  autoOff: 'Off',
  autoTurnOn: 'Turn auto-run on',
  autoTurnOff: 'Turn auto-run off',
  autoReveal: 'Answer (multiple choice)',
  autoMapReveal: 'Answer (map)',
  autoPractice: 'Practice answer and card',
  autoLeaderboard: 'Leaderboard',
  autoBreak: 'Photo break',
  autoPodium: 'Each podium place',
  autoSecondsUnit: 'sec',
  autoBreaksLabel: 'Photo breaks after rounds',
  autoBreaksHint: 'Round numbers, practice not counted, for example 3, 7. Leave empty for no breaks.',
  autoNextIn: 'Next step in {n} s',
  autoLobby: 'Everything runs by itself once you tap Start game.',
  autoLobbyOff: 'Auto-run is off: you press the button after every step.',
  autoQuestion: 'The question ends by itself when time is up or everyone has answered.',
  autoPaused: 'Paused. Tap “Resume” to carry on.',
  autoManual: 'Auto-run is off. Press the button above to move on.',
  autoDone: 'The game is over.',
  autoBadSeconds: 'Enter a whole number from {min} to {max}.',
  autoBadRounds: 'Enter round numbers from 1 to 100, separated by commas.',
  autoSaved: 'Saved',

  // Moderation
} as const

export type StringKey = keyof typeof s

/** Fills `{name}` placeholders. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole))
}
