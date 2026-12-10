const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function validateBorrowDates(pickupDate, returnDate) {
  const pickup = parseDate(pickupDate);
  const returned = parseDate(returnDate);
  if (!pickup || !returned) return 'Enter valid pickup and return dates.';
  if (returned < pickup) return 'Return date cannot be before pickup date.';
  if ((returned - pickup) / DAY_MS > 3) return 'Borrowing periods can be no longer than 3 days.';
  return null;
}

module.exports = { parseDate, validateBorrowDates };
