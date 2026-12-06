# DEVVERSE — Metric Definitions & Calculation Methodology

Every metric in DEVVERSE is computed from real, synchronized GitHub API data (`GET /user`, `GET /user/emails`, `GET /user/repos`, GraphQL `contributionsCollection`, and GraphQL/REST branch commit `history`). No values are fabricated; when upstream diff stats or contributor counts are unavailable, the UI displays **"Data unavailable"** or **"N/A"**.

---

## 1. Commit Metric Distinctions

DEVVERSE explicitly separates five commit concepts so commits are never silently double-counted:

| Metric | Definition | Deduplication & Scope |
|---|---|---|
| **1. GitHub Contribution Count** | Sum of daily counts in GitHub GraphQL `contributionsCollection.contributionCalendar` across enabled accounts in the active date window. Also tracks `restrictedContributionsCount` (private activity reported by GitHub). | Official GitHub calendar definition (excludes non-default branches, unlinked Git emails, and some forked repo commits). |
| **2. Unique Authored Commits** | Count of distinct commit `sha` values across **all** synced public and private repositories and branches where `attribution_status != 'external_author'`. | Deduplicated globally by `sha`. Identical commits appearing on multiple branches, mirrors, or forks are counted **once**. |
| **3. Total Commit Objects** | Count of `(repository_id, sha)` commit records across synced repositories in the active filter scope. | Deduplicated per repository across branches, but **not** collapsed across separate repositories/forks. |
| **4. Commits Authored by Me** | Subset of Unique Authored Commits where `author.github_id` matches a connected account OR `lower(author.email)` matches a verified GitHub email or `{id}+{login}@users.noreply.github.com`. | Direct verified GitHub identity match. |
| **5. Secondary Identity Attributed Commits** | Subset of Unique Authored Commits matched via user-configured `customGitEmails` (`alias_matched`) OR where `committer` matches a connected identity while `author` differs (`other_identity_committer`). | Clearly labeled in UI as alias/committer-matched. |

---

## 2. Executive & Productivity KPIs

- **Public vs Private Commits**: Determined by `repository.is_private` on the canonical deduplicated commit record.
- **Total Coding Days**: Number of distinct `YYYY-MM-DD` calendar dates (in the user's configured IANA `timezone`) with $\ge 1$ Unique Authored Commit in the filter scope.
- **Current Streak**: Maximum consecutive active days ending on the reference end date (or yesterday if today has 0 commits yet).
- **Longest Streak**: Maximum consecutive active days across the filtered date range.
- **Longest Inactive Period**: Maximum gap `(date[i] - date[i-1]) - 1` days between consecutive active coding days.
- **Average Commits per Active Day**: `uniqueAuthoredCommits / totalCodingDays`.
- **Average Weekly Commits**: `uniqueAuthoredCommits / totalWeeksInWindow`.
- **Consistency Score (0–100)**:
  $$\text{round}\left(0.65 \times \frac{\text{activeWeeks}}{\text{totalWeeks}} \times 100 + 0.35 \times \frac{\text{totalCodingDays}}{\text{totalDays}} \times 100\right)$$
- **Monthly Growth %**: `((latestActiveMonthCommits - previousMonthCommits) / previousMonthCommits) * 100`. Returns `null` ("Data unavailable") if fewer than 2 months or `previousMonthCommits == 0`.
- **Total Additions / Deletions**: Sum of GraphQL commit diff `additions` and `deletions` across unique authored commits. Returns `null` ("Data unavailable") if no commit diff stats were returned.
- **Activity Anomaly Detection**: Flags active days whose commit count exceeds the active daily mean by $Z \ge 2.0$ (requires $\ge 10$ active days and $\sigma > 0.5$).

---

## 3. Timezone & Date Boundary Rules

- All GitHub timestamps are stored in UTC (`timestamptz`).
- Before grouping into Heatmaps, Streaks, Hourly (`00:00–23:00`), Weekday, Monthly, or Yearly buckets, timestamps are converted into the user's selected IANA timezone (`Intl.DateTimeFormat`) so local late-night commits are assigned to the correct local day.

---

## 4. Known GitHub API & Historical Limitations

1. **Private Repositories**: Require the OAuth `repo` scope (or fine-grained token repository read permissions). Without it, private repositories cannot be listed or queried.
2. **Rebased / Force-Pushed History**: Commits orphaned by history rewrites are no longer reachable from branch tips via GitHub APIs; previously synced records are preserved locally/in Supabase unless resynced from scratch.
3. **Branch Coverage**: Sync prioritizes the default branch plus up to 5 additional active branches per repository to respect GitHub API rate limits.
4. **No Productivity Equivalence**: Commit counts reflect Git version-control events and **do not** measure code quality, complexity, or hours worked.
