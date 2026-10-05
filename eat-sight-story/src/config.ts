// Venue settings. These were the "Tweaks" props in the design prototype.
export const CONFIG = {
  /** Draw fixtures (stairs, bar, cashier…) on the floor plan. */
  showRooms: true,
  /** Table turnover buffer between bookings on the same table, in minutes (0–30). */
  buffer: 15,
  /** Online deposit per guest in THB. 0 disables the deposit step. */
  depositPerGuest: 300,
  /**
   * 'demo' pins "now" to Sat 3 Oct 2026 18:40 so the seeded data matches the design.
   * 'live' uses the device clock (seed data is generated around the real date).
   */
  clock: 'demo' as 'demo' | 'live',
};
