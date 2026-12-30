// Small helpers that turn data into text for the screen.
const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

// 1500 -> "₹1,500"
export function formatRupees(amount) {
  return rupees.format(amount);
}

export const TYPE_LABELS = { AC: 'AC', NON_AC: 'Non-AC' };
