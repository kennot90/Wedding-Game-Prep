// Host-facing text for the seating planner on /admin. English only, like the rest of /admin.

export { fmt } from '../strings'

export const sp = {
  tab: 'Seating',
  title: 'Seating plan',
  loading: 'Loading the seating plan…',

  // Saving
  saved: import.meta.env.MODE === 'pages' ? 'Saved in this tab · refresh resets the plan' : 'All changes saved',
  unsaved: 'Unsaved changes…',
  saving: 'Saving…',
  saveFailed: 'Could not save: {reason}',
  retry: 'Try again',
  conflictTitle: 'The seating plan was changed on another device.',
  conflictBody:
    'Load theirs to see their changes (yours on this page are dropped), or keep yours and overwrite theirs.',
  loadTheirs: 'Load theirs',
  keepMine: 'Keep mine',

  // Views
  viewTables: 'Tables',
  viewRoom: 'Room',

  // Guests
  guests: 'Guests',
  addGuest: 'Add',
  guestName: 'Guest name',
  pasteList: 'Paste a list',
  pasteHint: 'One name per line.',
  addPasted: 'Add {n} guests',
  addedGuests: 'Added {n} guests.',
  search: 'Search guests',
  unseated: 'Unseated',
  unseatedEmpty: 'Everyone has a seat.',
  unseatedNoMatch: 'No unseated guest matches.',
  dropHereToUnseat: 'Drop here to unseat',
  seatedCount: '{seated} of {total} seated',
  matches: '{n} found',

  // Selected guest
  editGuest: 'Guest',
  note: 'Note (only you see it)',
  moveTo: 'Move to table',
  moveToPick: 'Choose a table…',
  full: 'full',
  unseat: 'Unseat',
  removeGuest: 'Remove guest',
  removeGuestTitle: 'Remove {name}?',
  removeGuestBody: 'They leave the guest list and lose their seat.',
  done: 'Done',
  seatOf: '{table}, seat {seat}',
  notSeated: 'Not seated yet',

  // Tables
  addTable: 'Add table',
  shape: 'Shape',
  round: 'Round',
  rectangle: 'Rectangular',
  rotate: 'Rotate',
  move: 'Move',
  selectedTable: 'Selected table',

  seatsPerTable: 'Seats',
  noTables: 'No tables yet. Add one to start seating guests.',
  tableName: 'Table name',
  removeTable: 'Remove table',
  removeTableTitle: 'Remove {name}?',
  removeTableBody: 'Its {n} guests go back to the unseated list.',
  count: '{seated}/{seats}',
  fullBadge: 'Full',
  emptySeat: 'empty',
  seatLabel: 'Seat {n}',

  // Moves
  tableFull: '{table} is full. Drop onto a seat to swap, or add seats.',
  tooManyToShrink: '{table} has {n} guests, so it needs at least {n} seats.',

  // Room
  roomLead: 'Drag a table to move it. Select a table to turn it or use the arrows for small adjustments.',
  addLandmark: 'Add landmark',
  landmarkName: 'Landmark (e.g. Stage, Entrance)',
  removeLandmark: 'Remove {label}',
  resetLayout: 'Reset positions and angles',

  // CSV
  exportCsv: 'Export CSV',
  importCsv: 'Import CSV',
  importedCsv: 'Imported {n} guests ({seated} seated).',
  importSkipped: '{n} could not be seated where the file said and are unseated.',
  importEmpty: 'No guests found in that file. The first column should be the name.',

  errOffline: 'No connection to the server',
  errUnauthorized: 'Your admin session ended. Log in again.',
  errInvalid: 'The server refused the plan',
  errTooLarge: 'The plan is too large',
  errServer: 'Server error',
}
