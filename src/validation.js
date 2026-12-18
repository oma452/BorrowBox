const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LOAN_DAYS = 3;

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

// Today's date (YYYY-MM-DD) in the server's local time zone.
function todayString(now = new Date()) {
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function validateBorrowDates(pickupDate, returnDate, today = todayString()) {
  const pickup = parseDate(pickupDate);
  const returned = parseDate(returnDate);
  if (!pickup || !returned) return 'Enter valid pickup and return dates.';
  if (pickupDate < today) return 'Pickup date cannot be in the past.';
  // The proposal allows a same-day loan: the return date must not be before pickup.
  if (returned < pickup) return 'Return date cannot be before the pickup date.';
  if ((returned - pickup) / DAY_MS > MAX_LOAN_DAYS) return `Borrowing periods can be no longer than ${MAX_LOAN_DAYS} days.`;
  return null;
}

module.exports = { MAX_LOAN_DAYS, parseDate, todayString, validateBorrowDates };
