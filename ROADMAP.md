# Remaining roadmap

| Phase | Work | Verification |
| --- | --- | --- |
| 2. Result correctness | Align Calculator counts and GWA denominator, protect overflow, retain saved precision in Planner, refresh stale projections, and correct misleading Honors statuses and transfer-unit validation. | Test fractional inputs, cutoff boundaries, missing data, and edits following a result. |
| 3. Content and policy | Confirm the About destination, official honors thresholds, grade inclusion rules and rounding policy with the owner. | Verify every navigation target and test eligibility cases against approved policy. |
| 4. Maintenance and performance | Consolidate duplicated calculation and validation paths once regression coverage exists. Measure repeated DOM work and storage reads on representative histories. | Compare behavior and timings and preserve the existing page layouts. |
