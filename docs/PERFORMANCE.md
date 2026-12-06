# Performance and Audits — Spendwise

No application or baseline exists yet. Prioritize readable calculations, fast startup, and responsive transaction entry; do not optimize for an unmeasured score.

Before public release, audit public `/` and representative `/tools/*` calculators; private account/finance screens must not be indexed. Lighthouse medians: Performance ≥90, Accessibility ≥95, Best Practices ≥95, and SEO ≥90 on public routes. Run three reproducible production-build measurements per route/viewport and retain raw results plus medians; these are target gates, not achieved scores. If public routes are prerendered, verify generated HTML contains no user-entered values, account/session state, or private financial data.

Measure UI startup, current Firebase/Express API latency, and—after Phase 6—Supabase Edge Function/PostgreSQL transaction and calendar-query latency separately. Measure cache reads, recurrence expansion, and projections independently. Avoid loading charts on public calculators if they are not needed. Keep transaction lists responsive at a realistic synthetic data size and verify on a real mobile device. A service worker may cache the application shell but never authenticated financial responses; do not transmit data to third-party telemetry.

Create the runner/CI artifacts only before public release; pin browser, build, locale, seed, and fixture versions. Lab scores are not field-user metrics.
