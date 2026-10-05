# Eat Sight Story · ระบบจัดการโต๊ะ

Table & booking manager for Eat Sight Story (riverside, Wat Arun view), implemented from the
Claude Design file `Eat Sight Story Booking.dc.html`.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## Screens

| Screen | Component |
| --- | --- |
| ไทม์ไลน์ — per-table timeline, capacity sparkline, drag bookings onto rows, drag/resize bars | `src/components/Timeline.tsx` |
| ผังโต๊ะ — floor plans (ชั้น 1/2), time scrubber, layout presets, layout editor | `src/components/FloorPlan.tsx` |
| Booking list / detail / day summary / layout editor panels | `BookingPool.tsx`, `SidePanel.tsx` |
| บันทึกการจอง — staff entry form with live 80-guest capacity check | `BookingForm.tsx` |
| ประวัติ — searchable history with stats | `History.tsx` |
| หน้าจองลูกค้า — 4-step guest booking flow (phone frame) | `GuestBooking.tsx` |

## Structure

- `src/store.ts` — single external store (`useSyncExternalStore`) holding all state plus the business
  rules: 80-guest cap checked every 15 min, table clash detection with turnover buffer, status
  transitions, drag logic. Booking/layout data persists to `localStorage` (`eatsight-booking-v4`).
- `src/lib/seed.ts` — deterministic demo data (±14 days around today).
- `src/lib/floor.ts` — floor-plan geometry, table sizes and chair placement.
- `src/config.ts` — settings that were "Tweaks" in the prototype: `showRooms`, `buffer`,
  `depositPerGuest`, and `clock` (`'demo'` pins now to Sat 3 Oct 2026 18:40, `'live'` uses the device clock).

## Not production-ready yet

- No backend: data lives in the browser's localStorage only.
- Deposit payment is simulated (PromptPay slip upload / card form). Wire a payment provider before going live,
  and don't collect card numbers in this app; use the provider's hosted fields.
