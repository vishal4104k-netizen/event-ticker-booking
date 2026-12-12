# Backend Test & Coverage Report

**Execution Date:** 2026-12-12  
**Test Runner:** Vitest v3.1.1 + Supertest + Real PostgreSQL 17 (`ticker_booking_system_test`)  
**Coverage Provider:** V8 (`vitest run --coverage`)

## Summary
| Metric | Result |
| --- | --- |
| **Test Suites** | 16 passed (16 total) |
| **Total Tests** | 89 |
| **Passed** | 89 |
| **Failed** | 0 |
| **Skipped** | 0 |
| **Statements Coverage** | 90.03% |
| **Branch Coverage** | 82.41% |
| **Function Coverage** | 95.74% |
| **Line Coverage** | 90.03% |

## Module Coverage Breakdown
| Module | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| `src/modules/auth` | 98.67% | 96.77% | 100.00% | 98.67% |
| `src/modules/inventory` | 96.07% | 91.66% | 100.00% | 96.07% |
| `src/modules/events` | 94.55% | 78.94% | 100.00% | 94.55% |
| `src/modules/bookings` | 89.26% | 89.39% | 100.00% | 89.26% |
| `src/shared/cache` | 91.17% | 81.81% | 100.00% | 91.17% |
| `src/shared/errors` | 100.00% | 100.00% | 100.00% | 100.00% |
| `src/middleware` | 83.44% | 81.57% | 100.00% | 83.44% |

## Critical Concurrency & Reliability Test Results
1. **Last-Ticket Race (Scenario 1)**: 2 concurrent users requesting 1 remaining ticket -> 1 `201 Created`, 1 `409 Conflict`, `availableSeats = 0`, 1 `CONFIRMED` booking.
2. **High-Contention Multi-User Booking (Scenario 2)**: 10 concurrent users requesting 2 tickets each on 10 available seats -> 5 `201 Created`, 5 `409 Conflict`, `availableSeats = 0`, 5 `CONFIRMED` bookings.
3. **Book + Cancel Inventory Restoration (Scenario 3)**: Booking 4 of 5 tickets reduces inventory to 1; cancelling restores inventory to 5 and sets status `CANCELLED`.
4. **Concurrent Cancellation (Scenario 4)**: 2 simultaneous cancellation requests on the same booking -> 1 `200 OK`, 1 `409 Conflict`, inventory restored **exactly once**.
5. **Durable Idempotency**: 5 concurrent booking requests with the same `Idempotency-Key` -> all return `201` with the same `bookingReference`, 1 booking row created, inventory decremented once; different payload with same key returns `409 IDEMPOTENCY_KEY_CONFLICT`.
6. **Transaction Rollback**: Simulated DB failures inside booking and cancellation transactions roll back inventory and booking status atomically.
