// The single explicit state object for the front end.
export const state = {
  user: null,
  csrfToken: null,
  items: [],
  categories: [],
  // J1 search box and filter selections, held in state as proposed.
  filters: { search: '', category: '', availableOnly: false },
  searchTimer: null,
  view: 'browse',
  staffTab: 'requests',
  staffStatus: 'pending',
  modalItem: null,
  pendingBorrowItem: null
};
