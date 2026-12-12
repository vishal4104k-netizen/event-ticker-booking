# Backend Test & Coverage Report

**Execution Date:** 2026-12-12  
**Test Runner:** Vitest v3.1.1 + Supertest + Real PostgreSQL 17 (`ticker_booking_system_test`)  
**Coverage Provider:** V8 (`vitest run --coverage`)

## Summary
| Metric | Result |
| --- | --- |
| **Test Suites** | 22 passed (22 total) |
| **Total Tests** | 106 |
| **Passed** | 106 |
| **Failed** | 0 |
| **Skipped** | 0 |
| **Statements Coverage** | 88.86% |
| **Branch Coverage** | 77.44% |
| **Function Coverage** | 94.11% |
| **Line Coverage** | 88.86% |

## Module Coverage Breakdown
| Module | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| `src/modules/audit` | 100.00% | 50.00% | 100.00% | 100.00% |
| `src/modules/auth` | 96.07% | 90.38% | 100.00% | 96.07% |
| `src/modules/inventory` | 96.07% | 91.66% | 100.00% | 96.07% |
| `src/modules/events` | 94.68% | 78.94% | 100.00% | 94.68% |
| `src/modules/seats` | 91.26% | 73.21% | 100.00% | 91.26% |
| `src/modules/bookings` | 89.88% | 88.00% | 100.00% | 89.88% |
| `src/modules/payments` | 89.64% | 70.27% | 91.66% | 89.64% |
| `src/modules/admin` | 84.91% | 48.48% | 86.66% | 84.91% |
| `src/shared/cache` | 91.17% | 81.81% | 100.00% | 91.17% |
| `src/shared/errors` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/middleware` | 83.44% | 82.05% | 100.00% | 83.44% |

## Critical Concurrency & Reliability Test Results
1. **Last-Ticket Race (Scenario 1)**: 2 concurrent users requesting 1 remaining ticket -> 1 `201 Created`, 1 `409 Conflict`, `availableSeats = 0`, 1 `CONFIRMED` booking.
2. **High-Contention Multi-User Booking (Scenario 2)**: 10 concurrent users requesting 2 tickets each on 10 available seats -> 5 `201 Created`, 5 `409 Conflict`, `availableSeats = 0`, 5 `CONFIRMED` bookings.
3. **Book + Cancel Inventory Restoration (Scenario 3)**: Booking 4 of 5 tickets reduces inventory to 1; cancelling restores inventory to 5 and sets status `CANCELLED`.
4. **Concurrent Cancellation (Scenario 4)**: 2 simultaneous cancellation requests on the same booking -> 1 `200 OK`, 1 `409 Conflict`, inventory restored **exactly once**.
5. **Concurrent Seat Hold Race**: 5 simultaneous users attempt to hold the exact same seat -> 1 `201 Created`, 4 `409 Conflict`; multi-seat partial holds roll back atomically.
6. **Payment Verification & Refund Safety**: Invalid HMAC signature releases held seats and marks booking `PAYMENT_FAILED`; expired hold on `verify` marks payment `REFUNDED` (`409 HOLD_EXPIRED_REFUNDED`); duplicate `verify` calls are idempotent.
7. **Durable Idempotency**: 5 concurrent booking requests with the same `Idempotency-Key` -> all return `201` with the same `bookingReference`, 1 booking row created, inventory decremented once.
8. **Transaction Rollback**: Simulated DB failures inside booking and cancellation transactions roll back inventory and booking status atomically.
