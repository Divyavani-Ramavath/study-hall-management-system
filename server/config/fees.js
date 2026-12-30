// Monthly fee in rupees for each cabin type. This is the only place to change them.
// The keys are also the list of allowed cabin types.
export const MONTHLY_FEES = {
  AC: 1500,
  NON_AC: 1000,
};

// When the first fee is due: 'JOINING_DATE' or 'ONE_MONTH_LATER'.
export const FIRST_FEE_DUE = 'JOINING_DATE';
