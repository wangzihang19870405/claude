# PRD — Daybook (Working Title)

**A local-first daily expense tracker built around a 3-second entry.**

| Field | Value |
|---|---|
| Document version | 1.1 (Draft) |
| Author | Product |
| Date | 2026-11-28 |
| Status | For review |
| Target release | v1.0 MVP — see §14 |

---

## 1. Executive Summary

Daybook is a personal finance app whose entire product thesis is one number: **median time from "I just paid" to "it's recorded" under 3 seconds.** Every existing tracker dies the same death — users stop logging within two weeks because entry is a chore, and an expense tracker without data is a clock without hands.

We win by making the daily recording loop nearly free (numeric-pad-first entry, offline, zero account required), then converting that raw log into the two answers people actually want: *where did my money go this month?* and *am I overspending?*

- **Platform:** iOS + Android (shared codebase, e.g. Flutter)
- **Business model:** free core, no ads; optional one-time Pro upgrade (sync, bill import, advanced reports)
- **Markets:** China first (zh-CN), English localization at launch
- **North Star metric:** Daily Logging Rate — % of MAU who log ≥ 1 expense on a given day

## 2. Problem & Opportunity

**The problem.** People pay 20–60 times a day (mobile pay, cards, cash) and remember almost none of it. Existing tools fail for predictable reasons:

| Failure mode | Typical apps |
|---|---|
| Entry takes > 10s, demands fields the user doesn't have (account, counterparty) | Classic ledger apps |
| Budget-first philosophy requires upfront setup before any value | YNAB-likes |
| Cloud-account-first, ads, or subscription nagging | Free trackers |
| Auto-synced bank feeds don't exist for CN consumer payment rails (Alipay/WeChat) | Western apps |

**The opportunity.** In China, ~90% of consumer payments run through two QR-code rails whose *monthly bill CSVs* are exportable. That means a local-first app can offer the core loop manually at 3s/entry, then optionally bulk-import a full month in one tap. Nobody needs our servers to hold anything — which is both a cost advantage and a privacy pitch.

**Key insight:** habit > features. The product is a habit machine with reports bolted on, not a reporting tool with a habit bolted on.

## 3. Target Users & Personas

**P1 — "Fresh Graduate" Wei, 24, tier-1 city, mobile-pay-only.**
Pays with WeChat/Alipay 30+ times/day, feels broke by month-end, has 0 patience for bookkeeping. *Success: logs daily for 4 straight weeks, opens monthly report twice.*

**P2 — "Subscription-Loaded" Lin, 30, tech professional.**
Loses track of recurring charges (streaming, SaaS, memberships). Wants a subscriptions ledger and a monthly total. *Success: catalogues 8+ subscriptions in week 1, is warned before a forgotten renewal.*

**P3 — "Household CFO" Chen, 34, parent.**
Plans a family budget, reviews monthly with spouse. Needs budgets, category caps, and export. *Success: sets a monthly budget in session one; stays under it 2 of 3 months.*

Primary build target: **P1**. P2/P3 are reachable via the same data model (recurring entries, budgets) without dedicated flows in v1.

## 4. Jobs to be Done

1. *When I just paid for something*, I want to log it in seconds, **so that** I build the record without doing accounting work.
2. *When I'm lying in bed at night*, I want a 10-second review of today + a nudge if I missed anything, **so that** my log stays complete.
3. *When the month ends*, I want a readable breakdown, **so that** I can answer "where did my money go?" without spreadsheets.
4. *When I'm about to overspend*, I want a warning at the moment of logging, **so that** I decide with information.
5. *When I leave or lose the app*, I want every cent exportable in open formats, **so that** my data is never held hostage.

## 5. Goals & Success Metrics

| Layer | Metric | v1.0 target (day 60 post-GA) |
|---|---|---|
| North Star | Daily Logging Rate (% MAU logging ≥1 expense/day) | ≥ 35% |
| Activation | % installs logging first expense < 60s | ≥ 70% |
| Retention | D1 / D7 / D30 | 45% / 25% / 12% |
| Habit | % users with ≥ 21-day logging streak | ≥ 8% |
| Efficiency | Median manual entry duration | < 3s |
| Trust | Crash-free sessions / data-loss incidents | > 99.5% / 0 |
| Guardrail | Reminder opt-out rate | < 5% |
| Business (v1.x) | Pro conversion | ≥ 3% of MAU |

Anti-goals for v1.0 (explicitly out): social/sharing feeds, investment tracking, loans/credit management, bank aggregation, ads.

## 6. Scope & Release Phasing

| Phase | Theme | Contents |
|---|---|---|
| **v1.0 MVP** | The 3-second habit | Manual entry, categories, accounts-lite, monthly budget + alerts, day/month views, reminders, CSV export, local backup, biometric lock |
| **v1.1** | Insight | NL quick-entry ("coffee 32"), auto-categorization, per-category budgets, recurring auto-post, streaks, monthly report card, widget/quick-tile |
| **v1.2** | Import & sync | Alipay/WeChat bill CSV import, cloud sync + multi-device (Pro), subscription overview |
| **v2.0** | Household | Shared ledgers, rollover budgets, multi-currency, photo-receipt OCR |

## 7. Functional Requirements

Priority: **P0** = MVP-blocking; **P1** = fast-follow; **P2** = later. Acceptance criteria listed for P0.

### FR-1 Expense Capture — *the core*

| ID | Requirement | Pri |
|---|---|---|
| 1.1 | Numeric-pad-first entry screen: amount → auto-suggested category → save. No required field besides amount. | P0 |
| 1.2 | Entry flow reachable in 1 tap from app home; home screen resumes into it. | P0 |
| 1.3 | Optional per-entry: note, date (defaults now), account, tag. Date accepts "yesterday". | P0 |
| 1.4 | Offline-first: entry saved locally instantly; sync later if cloud enabled. | P0 |
| 1.5 | Edit/delete any entry from day list with undo toast (5s). | P0 |
| 1.6 | Home-screen widget and OS quick-tile entry (Android tile, iOS widget/Action button). | P1 |
| 1.7 | Natural-language parsing in the amount field ("coffee 32" → note "coffee", amount 32). | P1 |
| 1.8 | Attach receipt photo; store compressed, local-only by default. | P2 |

**Acceptance (P0):**
- Median completion time (tap add → saved) ≤ 3s, measured via analytics on internal beta.
- Kill the app mid-entry: amount already typed is restored on relaunch.
- 100 consecutive entries with airplane mode on → 0 lost.

### FR-2 Categories

| ID | Requirement | Pri |
|---|---|---|
| 2.1 | 14 default categories (icon + color), covering CN spending patterns (incl. milk tea / food delivery granularity in "Food"). | P0 |
| 2.2 | Add/rename/merge custom categories; merge migrates history. | P0 |
| 2.3 | Frequently-used + time-of-day category suggestions (morning → breakfast). | P1 |
| 2.4 | Keyword rules → auto-category (runs on device). | P1 |
| 2.5 | Tags, independent of category. | P1 |

**Acceptance (P0):** suggested category is correct on ≥ 60% of entries in beta telemetry; category merge completes < 1s for 1,000-entry history.

### FR-3 Accounts (lite)

| ID | Requirement | Pri |
|---|---|---|
| 3.1 | Accounts as a flat list (Cash, WeChat Pay, Alipay, Card 1…). Optional per-entry. | P0 |
| 3.2 | Optional running balance per account; warning when manual balance conflicts with computed. | P1 |
| 3.3 | Transfers between accounts (not counted as spend). | P1 |
| 3.4 | Multi-currency with manual FX rate. | P2 |

### FR-4 Budgets

| ID | Requirement | Pri |
|---|---|---|
| 4.1 | Single monthly total budget, settable during onboarding ("rough number is fine"). | P0 |
| 4.2 | Pace indicator: spent vs. day-of-month pace on home. | P0 |
| 4.3 | Push alert at 80% and 100% of monthly budget. | P0 |
| 4.4 | Per-category budgets. | P1 |
| 4.5 | Alert timing options (at logging time vs. daily digest). | P1 |
| 4.6 | Rollover (unused budget → next month). | P2 |

**Acceptance (P0):** budget alert fires within 60s of the logging event that crosses the threshold; pace math correct for 28/30/31-day months.

### FR-5 Recurring & Subscriptions

| ID | Requirement | Pri |
|---|---|---|
| 5.1 | Mark any entry as recurring (weekly/monthly/custom). | P1 |
| 5.2 | Auto-post on due date + notification with 1-tap confirm/edit. | P1 |
| 5.3 | Subscriptions overview: next charge date, monthly equivalent total. | P1 |

### FR-6 Reporting

| ID | Requirement | Pri |
|---|---|---|
| 6.1 | Day view: entries grouped by day, daily total, week strip. | P0 |
| 6.2 | Month view: total, category donut, top-5 days, MoM delta. | P0 |
| 6.3 | Monthly calendar heat-map of daily spend. | P1 |
| 6.4 | Category drill-down: trend line, top merchants (from notes). | P1 |
| 6.5 | Shareable monthly report card (image). | P2 |

### FR-7 Reminders & Habit

| ID | Requirement | Pri |
|---|---|---|
| 7.1 | Daily reminder at user-chosen time; default 21:30. | P0 |
| 7.2 | Smart variant: only if the day has no entries (quiet if already complete). | P1 |
| 7.3 | Streak counter + milestone states (7/21/100 days). | P1 |
| 7.4 | Weekly digest notification (Sunday 20:00, configurable). | P1 |

**Acceptance (P0):** reminder delivery ≥ 99% on opted-in devices; deep-link lands on today's entry screen.

### FR-8 Search & Filter

| ID | Requirement | Pri |
|---|---|---|
| 8.1 | Full-text search across notes/categories/merchants. | P0 |
| 8.2 | Filters: category, date range, amount range, account. | P1 |

### FR-9 Data Ownership

| ID | Requirement | Pri |
|---|---|---|
| 9.1 | CSV export of all entries (schema documented in-app). | P0 |
| 9.2 | Local encrypted backup file + restore. | P0 |
| 9.3 | Hard delete: wipe all data, one tap, no account to cancel. | P0 |
| 9.4 | CSV import (generic) with column mapping. | P1 |
| 9.5 | Alipay / WeChat Pay bill CSV import, one file → one tap review → commit. | P1 |
| 9.6 | E2E-encrypted cloud sync, multi-device (Pro). | P1 |

### FR-10 Settings

Base currency (P0), zh-CN/en (P0), dark mode (P0), biometric lock + PIN fallback (P0), haptics (P1).

## 8. Key User Flows

**Flow A — Record (the golden path).**
Home → tap `+` → numeric pad (auto-focus) → [type 32] → category chips auto-suggested → tap suggested chip → auto-save on chip tap (no explicit "save" button) → home with new day total animated. *One-handed, thumb-reachable, no keyboard rotation.*

**Flow B — Onboarding (< 90s, skippable).**
Language → currency → optional monthly budget number ("rough is fine") → optional reminder time → first entry prompt ("log what you just bought"). No account, no phone number, no permissions beyond notifications.

**Flow C — Evening catch-up.**
Reminder tap → today's entries listed with gaps unhighlighted → quick-add remaining → day marked complete (✓) → streak increments.

**Flow D — Month review.**
Month view → donut → tap category → trend + merchants → "compare with last month" → export CSV / share card.

## 9. Edge Cases & Error States

- **Entry in a different month** (user edits date back): appears in that month's totals; budget alerts not retro-fired.
- **Duplicate import vs. manual entry** on bill import: dedupe by (date, amount, merchant) hash, conflicts offered for review.
- **Timezone/clock jumps** (travel, manual clock): entries anchor to device-local date at save time; no re-bucketing after the fact.
- **DST / month boundaries:** reminder uses local wall-clock; month totals computed on device-local calendar.
- **Storage full:** entry save never silently fails — if disk write fails, keep value in memory, show persistent "unsaved" banner, block app backgrounding without confirmation.
- **Restore onto non-empty data:** merge with review; never auto-overwrite.
- **Biometric failure:** PIN fallback; after 5 failures, exponential lockout.

## 10. Non-Functional Requirements

| Area | Requirement |
|---|---|
| Performance | Cold start < 2s (P90); entry save < 300ms; report render < 1s for 10k entries |
| Reliability | Local DB (SQLite/Isar class) is source of truth; write-ahead logging; zero data loss on process kill |
| Privacy | Local-first; no account required; no analytics PII (amounts/categories never leave device); export before "wipe" offered |
| Security | DB at-rest encryption; biometric/PIN app lock; backups encrypted with user passphrase (loss = unrecoverable, stated plainly) |
| Accessibility | Dynamic type, WCAG AA contrast, screen-reader labels on all controls; entry flow operable one-handed |
| i18n | zh-CN + en at launch; currency/date formatting per locale; amount input uses locale keypad |
| Footprint | APK/IPA < 40MB; cold-start network requests: zero |
| Compatibility | iOS 15+ / Android 8+ |

## 11. Conceptual Data Model

```
Entry        { id, amount, currency, category_id, account_id?, note?, tag_ids[],
               occurred_at, created_at, source: manual|widget|nl|import, recurring_id? }
Category     { id, name, icon, color, parent_id?, sort }
Account      { id, name, kind: cash|wallet|card, currency, starting_balance? }
Budget       { id, scope: total|category_id, month_anchor, amount, rollover? }
Recurring    { id, template<Entry>, period, next_due, auto_post: bool }
Reminder     { time_local, smart: bool, enabled }
```

Invariants: entries are immutable audit rows (edits write new version + soft-delete); monthly totals are derivable, never stored as authoritative.

## 12. Analytics & Instrumentation

Events (no amounts in payloads — privacy stance):

| Event | Props |
|---|---|
| `entry_created` | source, duration_ms, has_note, has_category_suggestion_used |
| `entry_edited` / `entry_deleted` | — |
| `day_completed` | entries_count_bucket |
| `reminder_received` / `reminder_actioned` | delay_s |
| `budget_alert_shown` | threshold: 80\|100 |
| `report_opened` | view: day\|month\|category |
| `export_completed` / `backup_created` | format |
| `onboarding_step` | step, skipped |

Dashboards: activation funnel, entry-duration distribution, D1/D7/D30 cohorts, streak histogram, reminder action rate. Success review at day 30/60 post-GA against §5 targets.

## 13. Competitive Positioning

| App | Their bet | Our counter |
|---|---|---|
| Sui Shou Ji | Full-featured ledger | We are 10× faster to log; they are a spreadsheet |
| Qian Ji | Local, no-ads bookkeeping | Same privacy stance; we add habit loop (pace, streaks, smart nudge) |
| YNAB | Budget-first methodology | Zero methodology homework; budget is one optional number |
| Moze / MoneyWiz | Power-user polish | Power features land in v1.x+ after the habit is proven |

## 14. Release Plan

| Milestone | Content | Gate to pass |
|---|---|---|
| M1 (wk 4) | FR-1, FR-2, FR-3.1 + day view, internal dogfood | Median entry < 3s; 0 data-loss bugs |
| M2 (wk 6) | FR-4, FR-7.1, CSV export, lock, onboarding; closed beta (200 users, CN) | First-entry < 60s for 70%; D7 ≥ 20% |
| M3 (wk 9) | Polish, month view, search; **GA v1.0** | Crash-free > 99.5% in beta |
| v1.1 (wk +6) | NL entry, auto-category, widget, streaks, per-category budgets | — |
| v1.2 (wk +12) | Bill import, cloud sync (Pro) | Pro conversion ≥ 3% |

Team assumption: 2 engineers, 1 designer, 1 PM (fractional).

## 15. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Habit decay after week 2 (the classic death) | High | Fatal | Streaks, quiet-if-complete reminders, widget surface; measure D14 cohort weekly |
| Data loss destroys trust irrecoverably | Low | Fatal | Local DB WAL + auto local backup; §9 storage-full hard gate; "0 incidents" is a release gate |
| Reminder fatigue → opt-outs/uninstalls | Medium | High | Smart variant (only when day incomplete), rate cap 1/day, opt-out < 5% guardrail |
| Auto-categorization feels wrong → abandonment of suggestion | Medium | Medium | Always 1-tap correctable; teach rules from corrections; keep suggestion optional |
| Bill import format drifts (Alipay/WeChat Pay export changes) | Medium | Medium | Fail loudly to review screen; versioned parsers; community template updates |
| Privacy incident (even analytics) | Low | High | No amounts/PII in telemetry; local-first; third-party SDK audit at GA |

## 16. Open Questions

1. Final name + trademark clearance (working title "Daybook" likely collides in CN app stores).
2. Pro pricing: one-time ¥68 lifetime vs. ¥12/quarter subscription — test in v1.2 beta.
3. iOS-first vs. simultaneous Android launch for beta (recommend Android-first for CN dogfood scale).
4. WePay/Alipay import: v1.2 as planned, or pull into v1.1 if beta demands it?
5. Shared/household ledger data model — confirm v2.0, or earlier if P3 persona shows up strongly in beta.

## 17. Revision History

| Version | Date | Notes |
|---|---|---|
| 1.0 | 2026-11-28 | Initial draft |
| 1.1 | 2026-11-28 | Residual Chinese terms anglicized — document is now 100% English |
