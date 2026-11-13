# Daily plan model — PE-DAILY-1

Status: **draft, pending finance-advisor review (open decision D4)**. Engine version `1.0.0`.
Code: `packages/plan-engine/src/plan.ts`. Tests: `packages/plan-engine/tests/plan.test.ts`.

The engine is pure: no clock, no I/O, no network, no LLM. The API passes in "today" (the user's local date, validated to be within one day of the server's date). The same input always gives the same output, including the trace.

## Formula

All amounts are integer paise.

```
period          = calendar month containing today
daysRemaining   = days left in the period, including today

income          = max(plannedIncome, creditsReceivedThisMonth)                     PE-INC-1
commitments     = Σ monthly commitments (essential expenses, loan EMIs, insurance)
savingsBase     = max(savingsTarget, savedSoFar)                                    PE-SAV-1
absorbed        = min(exceptions, max(0, savingsTarget − savedSoFar))              PE-EXC-1
savings         = savingsBase − absorbed

pool            = income − commitments − savings − exceptions − spentBeforeToday
rawLimit        = floor(max(0, pool) / daysRemaining)
dailyLimit      = roundDownToRupee(rawLimit)                                        PE-ROUND-1

leftToday       = dailyLimit − spentToday                                           PE-DAY-1
remainingPool   = pool − spentToday
tomorrowLimit   = roundDownToRupee(floor(max(0, remainingPool) / (daysRemaining − 1)))   (null on the last day)
```

This is the brief's ENG-3 formula, `(income − commitments − savings − spent so far) / days remaining`, plus the explicit rules below.

## How each transaction is counted

Only transactions dated in the current month and on or before today are counted. Transactions are processed in date order, then by id, so the result does not depend on input order.

| Transaction | Bucket | Effect |
| --- | --- | --- |
| Credit, category `Transfer` | ignored | none |
| Credit, any other category | income | raises `creditsReceived` |
| Debit, category `Transfer` | ignored | none |
| Debit, category `Savings` | savings | raises `savedSoFar` |
| Debit with an exception tag (`emergency`, `trip`, `medical`, `social`, `other`) | exception | raises `exceptions` |
| Debit in a commitment's category | commitment, then spend | pays that commitment first (PE-COMMIT-1); anything over the budget is everyday spend |
| Any other debit | spend | `spentBeforeToday` or `spentToday` |

## Rules

- **PE-INC-1.** Income is the larger of planned monthly income and credits actually received this month. If the salary has not arrived yet, the plan still uses the planned figure.
- **PE-COMMIT-1.** A debit in a category budgeted as a commitment (for example `Housing` for rent) pays that commitment first. Paying rent therefore does not lower the daily limit twice. Spending above the budget for that category counts as everyday spending.
- **PE-SAV-1.** Savings is the larger of the target and what has already been moved to savings. Saving more than the target lowers the limit, because that money is gone.
- **PE-EXC-1 (exception-tagged spend).** One-off spending is taken first from the part of the savings target not yet saved, and only the excess reduces the pool. An emergency therefore shows up as lower savings for the month instead of a sudden drop in the daily limit, and the trace says so. If the target is already met, or there is none, the whole exception reduces the pool and is spread over the remaining days.
- **PE-DAY-1.** Everyday spending today does not change today's limit. It reduces what is left today, and tomorrow's limit absorbs it. Exceptions and other inputs do change today's limit when they are recorded.
- **PE-ROUND-1.** The limit is rounded down to whole rupees, so the app never overstates what is safe to spend. The remainder stays in the pool.
- A negative pool gives a limit of 0 and status `over`. The limit is never negative.

Status is `over` when the pool is ≤ 0 or `leftToday` < 0, `tight` when less than 20% of today's limit is left, and `on_track` otherwise.

## Trace (ENG-2)

Every `DailyPlan` carries `trace`, with these fields:

- `inputs`: every number that went in, with its source (`profile.income`, `transactions`, `plan.settings`, `calendar`).
- `steps`: each intermediate value with the expression that produced it.
- `rulesApplied`: which of the rules above fired, and by how much.
- `assumptions`: plain-language statements, including that review is pending.
- `evidence`: per transaction id, the bucket it went to and how much was counted.

### Why did my limit change?

`explainPlanChange(before, after)` uses only the two plans' traces. It swaps each input from `before` to `after` in a fixed order (income, commitments, savings, exceptions, spentBeforeToday, daysRemaining) and recomputes the limit after each swap. The per-input effects therefore always sum exactly to the total change. A change of month is reported as a single "new month" reason.

The API stores the last plan computed on each date (`planSnapshots`) and explains today's plan against the most recent earlier one.

## Questions for the finance advisor (D4)

1. Calendar month vs. salary-cycle period (for example the 25th to the 24th). The engine isolates this in `monthPeriod()`.
2. Should PE-EXC-1 absorb exceptions from savings, or spread them over the rest of the month?
3. Is `max(planned, received)` right for irregular income (freelancers), or should we use received-only once the first credit arrives?
4. Is rounding down to whole rupees acceptable, or should we round to ₹10?
5. Should essential variable expenses (groceries) be commitments, or part of the daily limit?
