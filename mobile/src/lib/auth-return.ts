export function authReturnTab(value: unknown) {
  return value === 'bookings' || value === 'calls' || value === 'training-plans'
    ? value
    : undefined;
}
