// The single explicit state object for the front end.
export const state = {
  user: null,
  csrfToken: null,
  items: [],
  categories: [],
  view: 'browse',
  staffTab: 'requests',
  staffStatus: 'pending',
  modalItem: null,
  pendingBorrowItem: null
};
