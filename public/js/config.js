// Shared constants for the BorrowBox front end.
export const STATUS_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  picked_up: 'Picked up',
  returned: 'Returned'
};

export const ITEM_CONDITIONS = ['New', 'Good', 'Fair', 'Worn'];

export const REQUEST_FILTERS = [['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['picked_up', 'Picked up'], ['returned', 'Returned'], ['rejected', 'Rejected']];

export const ITEM_ART = {
  Electronics: ['🔌', 'theme-blue'],
  'Study tools': ['📐', 'theme-lilac'],
  Presentation: ['📽️', 'theme-amber'],
  'Lab equipment': ['🧰', 'theme-green']
};
