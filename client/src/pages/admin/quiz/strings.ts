import { MIN_OPTIONS, MAX_OPTIONS } from '../../../../../shared/quiz'
import { PHOTO_MAX_BYTES } from '../../../../../shared/photos'
// Host-facing text for the quiz editor on /admin. English only, like the rest of /admin.
// The quiz content itself is bilingual and typed by the host.

export { fmt } from '../strings'

export const q = {
  tabHost: 'Host controls',
  tabQuiz: 'Quiz',
  title: 'Quiz questions',
  lead:
    import.meta.env.MODE === 'pages'
      ? 'Edit the sample rounds, then choose Save quiz to try them in this tab. Refreshing resets the demo.'
      : 'Build the rounds here. Changes stay on this page until you press “Save quiz”.',
  loading: 'Loading the quiz…',
  readOnly:
    'The game is running, so the quiz is read-only. You can edit it again after “Reset to lobby” on Host controls.',
  noRounds: 'No rounds yet. Add a map round or a choice round to begin.',

  importQuiz: 'Import browser quiz',
  importTitle: 'Preview this quiz?',
  importBody:
    '“{name}” has {n} questions. These will replace the rounds in the editor. Your live game stays the same until you choose Save quiz.',
  importConfirm: 'Preview questions',
  importFailed: 'Choose a playable wedding quiz (.html) or its question file (.json) under 1 MB.',
  importNotice:
    import.meta.env.MODE === 'pages'
      ? 'Check the questions below. Save quiz replaces the sample rounds in this tab.'
      : 'Check the questions below. Save quiz replaces the live rounds. Discard changes brings them back.',

  // List
  kindMap: 'Map pin',
  kindChoice: 'Multiple choice',
  seconds: '{n}s',
  doubleShort: 'Double points',
  needsWork: 'Needs fixing',
  noPrompt: 'No question yet',
  edit: 'Edit',
  copy: 'Copy',
  copyOf: 'Round {n} copied. The copy is round {copy}.',
  roundType: 'Round type',
  switchTitle: 'Change this round to {kind}?',
  switchBody: 'The question, photo, time and points stay. The {lost} will be cleared.',
  switchOk: 'Change type',
  lostMap: 'answer pin and answer name',
  lostChoice: 'options',
  restoredDraft: 'Your unsaved changes from last time were restored.',
  staleDraftDropped:
    'Unsaved changes from an older version of the quiz were thrown away, because the saved quiz has changed since.',
  discard: 'Discard changes',
  discardTitle: 'Discard unsaved changes?',
  discardBody: 'The quiz goes back to the last saved version. Anything typed since then is lost.',
  discardOk: 'Discard',
  photoHintChoice:
    import.meta.env.MODE === 'pages'
      ? 'Try a JPEG, PNG or WebP in this tab. Add the original photo again on your live site.'
      : 'JPEG, PNG or WebP. Shown above the options. Guests get a copy with the location removed.',
  view: 'View',
  moveUp: 'Move round {n} up',
  moveDown: 'Move round {n} down',
  delete: 'Delete',
  addMap: '+ Map round',
  addChoice: '+ Choice round',
  videoClue: 'Video',
  noPhoto: 'No photo',
  photoMissing: 'Photo not found',
  loadingPhoto: 'Loading photo…',
  deleteTitle: 'Delete round {n}?',
  deleteBody: 'This round is removed from the quiz when you save.',
  deleteOk: 'Delete round',

  // Form
  editingRound: 'Round {n}',
  backToRounds: '← All rounds',
  prompt: 'Question',
  photo: 'Clue photo (optional)',
  uploadPhoto: 'Upload photo',
  replacePhoto: 'Replace photo',
  removePhoto: 'Remove photo',
  uploading: 'Uploading…',
  photoAlt: 'Clue photo',
  photoHint:
    import.meta.env.MODE === 'pages'
      ? 'Try a JPEG, PNG or WebP in this tab. Set the answer on the map. Add the original photo again on your live site.'
      : 'JPEG, PNG or WebP. If the photo has a location, the answer pin is set from it. Guests get a copy with the location removed.',
  videoKept: 'This round has a video clue from quiz.json. Uploading a photo replaces it.',
  gpsFound: 'The answer pin was set from the photo’s location ({where}). Check it on the map.',
  gpsMissing:
    import.meta.env.MODE === 'pages'
      ? 'Choose the answer on the map or search for a place.'
      : 'This photo has no location. Tap the map or search to set the answer pin.',
  answerPin: 'Answer pin',
  answerPinHint: 'Tap the map or search for a place. Drag the pin to adjust it.',
  mapUnavailable: 'The map could not load. Check the internet connection.',
  pinAt: 'Pin at {where}',
  noPin: 'No answer pin yet.',
  answerLabel: 'Answer name (shown at the reveal)',
  closeness: 'How close counts?',
  presetDetail: 'Full points within {full} km',
  startHint: 'Guests’ maps open near the answer at this zoom, not centred on it.',
  customHint: 'Custom numbers (see Advanced).',
  previewStart: 'Show guests’ starting view',
  advanced: 'Advanced',
  fullRadius: 'Full points within',
  falloff: 'Fall-off distance',
  startZoom: 'Starting zoom',
  advancedHint:
    'Beyond the full-points distance, points drop to about a third for every fall-off distance further away. Zoom 1 shows the world, 20 a single street.',
  options: 'Options',
  optionsHint: MIN_OPTIONS + ' to ' + MAX_OPTIONS + ' options. Pick the correct one.',
  optionN: 'Option {n}',
  correct: 'Correct answer',
  markCorrect: 'Mark as correct',
  removeOption: 'Remove',
  addOption: '+ Add option',
  timeLimit: 'Time limit',
  secondsUnit: 'seconds',
  double: 'Double points',
  doubleHint: 'Up to 2000 points instead of 1000.',
  practice: "Practice round (doesn't count)",
  practiceHint: 'A warm-up so guests learn how to play. Shown like any round, but its points are thrown away.',
  practiceShort: 'Practice',

  // Save
  save: 'Save quiz',
  saving: 'Saving…',
  unsaved: 'Unsaved changes',
  allSaved: import.meta.env.MODE === 'pages' ? 'Saved in this tab' : 'All changes saved',
  theQuiz: 'the quiz',
  roundN: 'round {n}',
  roundsN: 'rounds {list} and {last}',
  fixOne: 'Not saved yet: 1 thing to fix in {rounds}.',
  fixMany: 'Not saved yet: {n} things to fix in {rounds}.',
  tapToGo: 'Tap one below to go there.',
  savedNote:
    import.meta.env.MODE === 'pages'
      ? 'Saved in this tab. Choose Host controls and Start game to play your quiz.'
      : 'Quiz saved. The big screen and phones use it from the next “Start game”.',
  errUnauthorized: 'Your login has ended. Reload the page and log in again.',
  conflictTitle: 'Someone saved the quiz from another device',
  conflictBody:
    'The quiz changed after you opened this page. Saving now replaces their changes with yours. To see their version instead, reload the page (your changes here are then thrown away).',
  conflictOk: 'Replace with mine',
  errNotInLobby: 'Not saved: the game has started. Edit the quiz again after “Reset to lobby”.',
  errInvalid: 'The server refused the quiz:',
  errTooLarge: `That file is too big (${PHOTO_MAX_BYTES / 1024 ** 2} MB at most).`,
  errWrongType: 'That file is not a JPEG, PNG or WebP photo.',
  errHeic:
    'iPhone HEIC photos cannot be read here. Send it as JPEG (on iPhone: Share, then Options, keep Location on), or pick “Most Compatible” in Camera settings.',
  errUnreadable: 'That photo could not be read. Try exporting it as JPEG.',
  errServer: 'Something went wrong on the server',
  errSaveFailed: 'The server could not store that. Nothing was changed. Try again, or tell whoever runs the server.',
  errOffline: 'Could not reach the server. Check the connection and try again.',
} as const
