import {
  buildIdentityMatcher,
  classifyCommitAttribution,
  deduplicateCommitsBySha,
} from "@/lib/github/attribution";
import type {
  AccountSummary,
  AnomalyEvent,
  CommitMessageCategory,
  CommitRecord,
  DashboardAnalyticsResponse,
  GitHubAccount,
  GitHubContributionDay,
  GlobalFilters,
  HeatmapDay,
  HourlyDistribution,
  InsightObservation,
  ProductivityInsights,
  RepositoryAnalytics,
  RepositoryRecord,
  TimelineBucket,
  WrappedData,
} from "@/lib/types";
import {
  diffDaysBetweenKeys,
  enumerateDateKeys,
  getIsoWeekKey,
  getLocalDateParts,
  getQuarterKey,
} from "./timezone";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function classifyCommitMessage(headline: string, isMerge: boolean): string {
  if (isMerge || /^merge\b/i.test(headline)) return "Merge / Sync";
  const lower = headline.trim().toLowerCase();
  if (/^(feat|feature)(\(|:|\s)/.test(lower) || /\badd(ed|ing)?\b/.test(lower)) return "Features";
  if (/^(fix|bugfix|hotfix)(\(|:|\s)/.test(lower) || /\bfix(ed|ing)?\b/.test(lower))
    return "Bug Fixes";
  if (/^(refactor|perf|clean)(\(|:|\s)/.test(lower) || /\brefactor\b/.test(lower))
    return "Refactoring";
  if (/^(docs|doc)(\(|:|\s)/.test(lower) || /\breadme\b/.test(lower)) return "Documentation";
  if (/^(test|tests|qa)(\(|:|\s)/.test(lower)) return "Testing";
  if (/^(chore|build|ci|deps|style)(\(|:|\s)/.test(lower)) return "Chores & CI";
  return "General";
}

function computeStreaksAndInactivity(
  activeDateKeysSorted: string[],
  referenceEndDateKey: string
): {
  currentStreak: number;
  longestStreak: number;
  longestInactivePeriod: { days: number; startDate: string; endDate: string } | null;
} {
  if (activeDateKeysSorted.length === 0) {
    return { currentStreak: 0, longestStreak: 0, longestInactivePeriod: null };
  }

  let longestStreak = 1;
  let running = 1;
  let longestInactive: { days: number; startDate: string; endDate: string } | null = null;

  for (let i = 1; i < activeDateKeysSorted.length; i++) {
    const gap = diffDaysBetweenKeys(activeDateKeysSorted[i - 1], activeDateKeysSorted[i]);
    if (gap === 1) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 1;
      const inactiveDays = gap - 1;
      if (inactiveDays > 0 && (!longestInactive || inactiveDays > longestInactive.days)) {
        longestInactive = {
          days: inactiveDays,
          startDate: activeDateKeysSorted[i - 1],
          endDate: activeDateKeysSorted[i],
        };
      }
    }
  }

  // Current streak: consecutive active days ending at referenceEndDateKey or yesterday
  const activeSet = new Set(activeDateKeysSorted);
  let cursor = referenceEndDateKey;
  if (!activeSet.has(cursor)) {
    const yesterday = new Date(`${referenceEndDateKey}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    cursor = yesterday.toISOString().slice(0, 10);
  }

  let currentStreak = 0;
  while (activeSet.has(cursor)) {
    currentStreak += 1;
    const d = new Date(`${cursor}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    cursor = d.toISOString().slice(0, 10);
  }

  return { currentStreak, longestStreak, longestInactivePeriod: longestInactive };
}

function heatmapLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (maxCount <= 1) return 2;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function computeDashboardAnalytics(params: {
  accounts: GitHubAccount[];
  repositories: RepositoryRecord[];
  commits: CommitRecord[];
  contributionDays: GitHubContributionDay[];
  filters: GlobalFilters;
  now?: Date;
}): DashboardAnalyticsResponse {
  const { accounts, repositories, commits, contributionDays, filters } = params;
  const now = params.now ?? new Date();
  const tz = filters.timezone || "UTC";
  const todayKey = getLocalDateParts(now.toISOString(), tz).dateKey;

  const enabledAccounts = accounts.filter((a) => a.isEnabled);
  const selectedAccountIds =
    filters.accountIds.length > 0
      ? new Set(filters.accountIds)
      : new Set(enabledAccounts.map((a) => a.id));

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const accountMatchers = accounts.map((acc) => ({
    accountId: acc.id,
    matcher: buildIdentityMatcher([acc]),
  }));

  const resolveCommitOwnerAccountId = (commit: CommitRecord): string => {
    let bestAccountId: string | null = null;
    let bestScore = 0;
    for (const entry of accountMatchers) {
      const status = classifyCommitAttribution(
        {
          authorGithubId: commit.authorGithubId,
          authorEmail: commit.authorEmail,
          committerGithubId: commit.committerGithubId,
          committerEmail: commit.committerEmail,
        },
        entry.matcher
      );
      const score =
        status === "authored_by_me"
          ? 3
          : status === "alias_matched"
          ? 2
          : status === "other_identity_committer"
          ? 1
          : 0;
      if (score > bestScore) {
        bestScore = score;
        bestAccountId = entry.accountId;
      }
    }
    return bestAccountId ?? commit.githubAccountId;
  };

  // Available options before language/repo/branch filters
  const scopedReposByAccount = repositories.filter((r) =>
    selectedAccountIds.has(r.githubAccountId)
  );
  const availableLanguages = Array.from(
    new Set(
      scopedReposByAccount
        .map((r) => r.primaryLanguage)
        .filter((l): l is string => Boolean(l))
    )
  ).sort();
  const availableBranches = Array.from(
    new Set(scopedReposByAccount.flatMap((r) => r.branches.map((b) => b.name)))
  ).sort();

  const yearsSet = new Set<number>();
  for (const c of commits) {
    const ownerAccId = resolveCommitOwnerAccountId(c);
    if (!selectedAccountIds.has(ownerAccId)) continue;
    if (c.attributionStatus === "external_author") continue;
    yearsSet.add(getLocalDateParts(c.authoredAt, tz).year);
  }
  const currentYear = getLocalDateParts(now.toISOString(), tz).year;
  yearsSet.add(currentYear);
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  // Filter repositories
  const repoIdsWithSelectedCommits = new Set<string>();
  for (const c of commits) {
    if (c.attributionStatus === "external_author") continue;
    if (selectedAccountIds.has(resolveCommitOwnerAccountId(c))) {
      repoIdsWithSelectedCommits.add(c.repositoryId);
    }
  }
  const matchingRepos = repositories.filter((r) => {
    if (!selectedAccountIds.has(r.githubAccountId) && !repoIdsWithSelectedCommits.has(r.id)) {
      return false;
    }
    if (filters.visibility === "public" && r.isPrivate) return false;
    if (filters.visibility === "private" && !r.isPrivate) return false;
    if (filters.repositoryId && r.id !== filters.repositoryId) return false;
    if (filters.language && r.primaryLanguage !== filters.language) return false;
    if (filters.branch && !r.branches.some((b) => b.name === filters.branch)) return false;
    return true;
  });
  const matchingRepoIds = new Set(matchingRepos.map((r) => r.id));

  // Filter commits by account, repo, branch, merges, and date boundaries
  const commitsMatchingRepoAndBranch = commits.filter((c) => {
    if (!selectedAccountIds.has(resolveCommitOwnerAccountId(c))) return false;
    if (!matchingRepoIds.has(c.repositoryId)) return false;
    if (c.attributionStatus === "external_author") return false;
    if (!filters.includeMerges && c.isMerge) return false;
    if (filters.branch && !c.branches.includes(filters.branch)) return false;
    return true;
  });

  // Yearly comparison across all matching repos (before year filter so YoY chart always works!)
  const { uniqueCommits: allTimeUniqueCommits } = deduplicateCommitsBySha(
    commitsMatchingRepoAndBranch
  );
  const yearlyMap = new Map<
    number,
    { totalCommits: number; publicCommits: number; privateCommits: number }
  >();
  for (const c of allTimeUniqueCommits) {
    const y = getLocalDateParts(c.authoredAt, tz).year;
    const entry = yearlyMap.get(y) ?? { totalCommits: 0, publicCommits: 0, privateCommits: 0 };
    entry.totalCommits += 1;
    if (c.isPrivateRepo) entry.privateCommits += 1;
    else entry.publicCommits += 1;
    yearlyMap.set(y, entry);
  }
  const yearlyComparison = Array.from(yearlyMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, val]) => ({ year, ...val }));

  // Apply year & custom date range filters
  const filteredCommits = commitsMatchingRepoAndBranch.filter((c) => {
    const parts = getLocalDateParts(c.authoredAt, tz);
    if (filters.year !== "all" && parts.year !== filters.year) return false;
    if (filters.dateFrom && parts.dateKey < filters.dateFrom) return false;
    if (filters.dateTo && parts.dateKey > filters.dateTo) return false;
    return true;
  });

  const { uniqueCommits, duplicateObjectsCollapsed } = deduplicateCommitsBySha(filteredCommits);

  // GitHub official contribution calendar sum in range
  const filteredCalendarDays = contributionDays.filter((d) => {
    if (!selectedAccountIds.has(d.githubAccountId)) return false;
    const yr = Number(d.date.slice(0, 4));
    if (filters.year !== "all" && yr !== filters.year) return false;
    if (filters.dateFrom && d.date < filters.dateFrom) return false;
    if (filters.dateTo && d.date > filters.dateTo) return false;
    return true;
  });

  const calendarByDate = new Map<string, number>();
  let githubContributionCount = 0;
  let githubRestrictedContributionCount = 0;
  for (const d of filteredCalendarDays) {
    githubContributionCount += d.totalCount;
    githubRestrictedContributionCount += d.restrictedCount;
    calendarByDate.set(d.date, (calendarByDate.get(d.date) ?? 0) + d.totalCount);
  }

  const commitsAuthoredByMe = uniqueCommits.filter(
    (c) => c.attributionStatus === "authored_by_me"
  ).length;
  const commitsAttributedToOtherIdentity = uniqueCommits.filter(
    (c) =>
      c.attributionStatus === "alias_matched" ||
      c.attributionStatus === "other_identity_committer"
  ).length;

  let publicCommits = 0;
  let privateCommits = 0;
  let totalAdditions = 0;
  let totalDeletions = 0;
  let hasAnyDiffStats = false;

  const dailyStats = new Map<
    string,
    {
      total: number;
      publicCount: number;
      privateCount: number;
      additions: number;
      deletions: number;
    }
  >();
  const hourlyBuckets: HourlyDistribution[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    commits: 0,
    publicCommits: 0,
    privateCommits: 0,
  }));
  const weekdayBuckets = WEEKDAY_NAMES.map((weekday) => ({
    weekday,
    commits: 0,
    publicCommits: 0,
    privateCommits: 0,
  }));
  const msgCategoryCounts = new Map<string, number>();
  const activeRepoIds = new Set<string>();

  for (const c of uniqueCommits) {
    activeRepoIds.add(c.repositoryId);
    if (c.isPrivateRepo) privateCommits += 1;
    else publicCommits += 1;

    if (c.additions !== null && c.deletions !== null) {
      hasAnyDiffStats = true;
      totalAdditions += c.additions;
      totalDeletions += c.deletions;
    }

    const parts = getLocalDateParts(c.authoredAt, tz);
    const dayEntry = dailyStats.get(parts.dateKey) ?? {
      total: 0,
      publicCount: 0,
      privateCount: 0,
      additions: 0,
      deletions: 0,
    };
    dayEntry.total += 1;
    if (c.isPrivateRepo) dayEntry.privateCount += 1;
    else dayEntry.publicCount += 1;
    dayEntry.additions += c.additions ?? 0;
    dayEntry.deletions += c.deletions ?? 0;
    dailyStats.set(parts.dateKey, dayEntry);

    hourlyBuckets[parts.hour].commits += 1;
    if (c.isPrivateRepo) hourlyBuckets[parts.hour].privateCommits += 1;
    else hourlyBuckets[parts.hour].publicCommits += 1;

    weekdayBuckets[parts.weekdayIndex].commits += 1;
    if (c.isPrivateRepo) weekdayBuckets[parts.weekdayIndex].privateCommits += 1;
    else weekdayBuckets[parts.weekdayIndex].publicCommits += 1;

    const category = classifyCommitMessage(c.messageHeadline, c.isMerge);
    msgCategoryCounts.set(category, (msgCategoryCounts.get(category) ?? 0) + 1);
  }

  // Heatmap date range
  const targetYear = filters.year === "all" ? currentYear : filters.year;
  const heatmapStart = filters.dateFrom ?? `${targetYear}-01-01`;
  const heatmapEnd =
    filters.dateTo ?? (targetYear === currentYear ? todayKey : `${targetYear}-12-31`);
  const allDateKeys = enumerateDateKeys(heatmapStart, heatmapEnd);
  let maxDayCommits = 0;
  for (const dateKey of allDateKeys) {
    const val = dailyStats.get(dateKey)?.total ?? 0;
    if (val > maxDayCommits) maxDayCommits = val;
  }

  const heatmap: HeatmapDay[] = allDateKeys.map((date) => {
    const stat = dailyStats.get(date);
    const totalCommits = stat?.total ?? 0;
    return {
      date,
      totalCommits,
      publicCommits: stat?.publicCount ?? 0,
      privateCommits: stat?.privateCount ?? 0,
      githubCalendarCount: calendarByDate.get(date) ?? 0,
      additions: stat?.additions ?? 0,
      deletions: stat?.deletions ?? 0,
      level: heatmapLevel(totalCommits, maxDayCommits),
    };
  });

  // Daily, Weekly, Monthly, Quarterly timelines
  const dailyTimeline: TimelineBucket[] = allDateKeys.map((date) => {
    const stat = dailyStats.get(date);
    return {
      key: date,
      label: date.slice(5),
      totalCommits: stat?.total ?? 0,
      publicCommits: stat?.publicCount ?? 0,
      privateCommits: stat?.privateCount ?? 0,
      additions: stat?.additions ?? 0,
      deletions: stat?.deletions ?? 0,
    };
  });

  const weeklyMap = new Map<string, TimelineBucket>();
  const monthlyMap = new Map<string, TimelineBucket>();
  const quarterlyMap = new Map<string, TimelineBucket>();

  for (const day of dailyTimeline) {
    const weekKey = getIsoWeekKey(day.key);
    const monthKey = day.key.slice(0, 7);
    const quarterKey = getQuarterKey(monthKey);

    const w = weeklyMap.get(weekKey) ?? {
      key: weekKey,
      label: weekKey,
      totalCommits: 0,
      publicCommits: 0,
      privateCommits: 0,
      additions: 0,
      deletions: 0,
    };
    w.totalCommits += day.totalCommits;
    w.publicCommits += day.publicCommits;
    w.privateCommits += day.privateCommits;
    w.additions += day.additions;
    w.deletions += day.deletions;
    weeklyMap.set(weekKey, w);

    const [yStr, mStr] = monthKey.split("-");
    const m = monthlyMap.get(monthKey) ?? {
      key: monthKey,
      label: `${MONTH_NAMES[Number(mStr) - 1]} ${yStr}`,
      totalCommits: 0,
      publicCommits: 0,
      privateCommits: 0,
      additions: 0,
      deletions: 0,
    };
    m.totalCommits += day.totalCommits;
    m.publicCommits += day.publicCommits;
    m.privateCommits += day.privateCommits;
    m.additions += day.additions;
    m.deletions += day.deletions;
    monthlyMap.set(monthKey, m);

    const q = quarterlyMap.get(quarterKey) ?? {
      key: quarterKey,
      label: quarterKey,
      totalCommits: 0,
      publicCommits: 0,
      privateCommits: 0,
      additions: 0,
      deletions: 0,
    };
    q.totalCommits += day.totalCommits;
    q.publicCommits += day.publicCommits;
    q.privateCommits += day.privateCommits;
    q.additions += day.additions;
    q.deletions += day.deletions;
    quarterlyMap.set(quarterKey, q);
  }

  const weeklyTimeline = Array.from(weeklyMap.values());
  const monthlyTimeline = Array.from(monthlyMap.values());
  const quarterlyTimeline = Array.from(quarterlyMap.values());

  // Streaks & Productivity insights
  const activeDatesSorted = Array.from(dailyStats.entries())
    .filter(([, v]) => v.total > 0)
    .map(([k]) => k)
    .sort();
  const { currentStreak, longestStreak, longestInactivePeriod } = computeStreaksAndInactivity(
    activeDatesSorted,
    heatmapEnd <= todayKey ? heatmapEnd : todayKey
  );

  let mostProductiveDay: ProductivityInsights["mostProductiveDay"] = null;
  for (const [date, stat] of dailyStats.entries()) {
    if (!mostProductiveDay || stat.total > mostProductiveDay.commits) {
      mostProductiveDay = { date, commits: stat.total };
    }
  }

  let mostProductiveMonth: ProductivityInsights["mostProductiveMonth"] = null;
  for (const m of monthlyTimeline) {
    if (m.totalCommits > 0 && (!mostProductiveMonth || m.totalCommits > mostProductiveMonth.commits)) {
      mostProductiveMonth = { month: m.key, label: m.label, commits: m.totalCommits };
    }
  }

  let mostActiveWeekday: ProductivityInsights["mostActiveWeekday"] = null;
  for (let index = 0; index < weekdayBuckets.length; index++) {
    const b = weekdayBuckets[index];
    if (b.commits > 0 && (!mostActiveWeekday || b.commits > mostActiveWeekday.commits)) {
      mostActiveWeekday = {
        weekday: b.weekday,
        index,
        commits: b.commits,
        percentage: uniqueCommits.length > 0 ? Math.round((b.commits / uniqueCommits.length) * 100) : 0,
      };
    }
  }

  const totalCodingDays = activeDatesSorted.length;
  const averageCommitsPerActiveDay =
    totalCodingDays > 0 ? Number((uniqueCommits.length / totalCodingDays).toFixed(2)) : 0;
  const activeWeeks = weeklyTimeline.filter((w) => w.totalCommits > 0).length;
  const totalWeeks = Math.max(1, weeklyTimeline.length);
  const averageWeeklyCommits = Number((uniqueCommits.length / totalWeeks).toFixed(1));
  const consistencyScore =
    uniqueCommits.length > 0
      ? Math.min(
          100,
          Math.round(
            (activeWeeks / totalWeeks) * 65 +
              (totalCodingDays / Math.max(1, allDateKeys.length)) * 35
          )
        )
      : 0;

  const weekendCommits = weekdayBuckets[0].commits + weekdayBuckets[6].commits;
  const weekdayCommits = uniqueCommits.length - weekendCommits;

  const productivity: ProductivityInsights = {
    mostProductiveDay,
    mostProductiveMonth,
    mostActiveWeekday,
    averageCommitsPerActiveDay,
    averageWeeklyCommits,
    longestInactivePeriod,
    currentStreak,
    longestStreak,
    consistencyScore,
    weekdayCommits,
    weekendCommits,
  };

  // Language distribution across matching repos
  const langBytes = new Map<string, { bytes: number; repos: Set<string> }>();
  for (const r of matchingRepos) {
    const entries = Object.entries(r.languages);
    if (entries.length > 0) {
      for (const [lang, bytes] of entries) {
        const prev = langBytes.get(lang) ?? { bytes: 0, repos: new Set<string>() };
        prev.bytes += bytes;
        prev.repos.add(r.id);
        langBytes.set(lang, prev);
      }
    } else if (r.primaryLanguage) {
      const prev = langBytes.get(r.primaryLanguage) ?? { bytes: 0, repos: new Set<string>() };
      prev.bytes += 1;
      prev.repos.add(r.id);
      langBytes.set(r.primaryLanguage, prev);
    }
  }
  const totalLangBytes = Array.from(langBytes.values()).reduce((s, v) => s + v.bytes, 0);
  const languageDistribution = Array.from(langBytes.entries())
    .map(([language, val]) => ({
      language,
      bytes: val.bytes,
      percentage: totalLangBytes > 0 ? Number(((val.bytes / totalLangBytes) * 100).toFixed(1)) : 0,
      repoCount: val.repos.size,
    }))
    .sort((a, b) => b.bytes - a.bytes);

  // Commit message analysis
  const commitMessageAnalysis: CommitMessageCategory[] = Array.from(msgCategoryCounts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage:
        uniqueCommits.length > 0 ? Number(((count / uniqueCommits.length) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Anomaly detection (Z-score >= 2.0 on active baseline)
  const anomalies: AnomalyEvent[] = [];
  if (activeDatesSorted.length >= 10) {
    const counts = activeDatesSorted.map((d) => dailyStats.get(d)?.total ?? 0);
    const mean = counts.reduce((s, v) => s + v, 0) / counts.length;
    const variance = counts.reduce((s, v) => s + (v - mean) ** 2, 0) / counts.length;
    const std = Math.sqrt(variance);
    if (std > 0.5) {
      for (const date of activeDatesSorted) {
        const count = dailyStats.get(date)?.total ?? 0;
        const z = (count - mean) / std;
        if (z >= 2.0) {
          anomalies.push({
            date,
            commits: count,
            baselineAverage: Number(mean.toFixed(1)),
            zScore: Number(z.toFixed(2)),
            kind: "spike",
            summary: `${count} commits on ${date} (${z.toFixed(1)}σ above your ${mean.toFixed(1)}/day active average).`,
          });
        }
      }
    }
  }
  anomalies.sort((a, b) => b.zScore - a.zScore);

  // Monthly growth percentage (latest non-empty month vs prior month)
  let monthlyGrowthPct: number | null = null;
  if (monthlyTimeline.length >= 2) {
    const nonEmptyIdx = monthlyTimeline.findLastIndex((m) => m.totalCommits > 0);
    if (nonEmptyIdx >= 1) {
      const curr = monthlyTimeline[nonEmptyIdx].totalCommits;
      const prev = monthlyTimeline[nonEmptyIdx - 1].totalCommits;
      if (prev > 0) {
        monthlyGrowthPct = Number((((curr - prev) / prev) * 100).toFixed(1));
      }
    }
  }

  // Per-account analytics (always show all connected accounts in account breakdown)
  const accountSummaries: AccountSummary[] = accounts.map((account) => {
    const accCommits = filteredCommits.filter(
      (c) => resolveCommitOwnerAccountId(c) === account.id
    );
    const { uniqueCommits: accUnique } = deduplicateCommitsBySha(accCommits);
    const accRepos = matchingRepos.filter((r) => r.githubAccountId === account.id);
    const accActiveRepoIds = new Set(accUnique.map((c) => c.repositoryId));
    const accPublic = accUnique.filter((c) => !c.isPrivateRepo).length;
    const accPrivate = accUnique.filter((c) => c.isPrivateRepo).length;
    const accAdditions = accUnique.reduce((s, c) => s + (c.additions ?? 0), 0);
    const accDeletions = accUnique.reduce((s, c) => s + (c.deletions ?? 0), 0);
    const accCalendar = filteredCalendarDays
      .filter((d) => d.githubAccountId === account.id)
      .reduce((s, d) => s + d.totalCount, 0);

    const accMonthMap = new Map<
      string,
      { commits: number; publicCommits: number; privateCommits: number }
    >();
    for (const m of monthlyTimeline) {
      accMonthMap.set(m.key, { commits: 0, publicCommits: 0, privateCommits: 0 });
    }
    for (const c of accUnique) {
      const mKey = getLocalDateParts(c.authoredAt, tz).monthKey;
      const entry = accMonthMap.get(mKey);
      if (entry) {
        entry.commits += 1;
        if (c.isPrivateRepo) entry.privateCommits += 1;
        else entry.publicCommits += 1;
      }
    }

    return {
      account,
      uniqueCommits: accUnique.length,
      publicCommits: accPublic,
      privateCommits: accPrivate,
      totalRepositories: accRepos.length,
      activeRepositories: accActiveRepoIds.size,
      sharePercentage:
        uniqueCommits.length > 0
          ? Number(((accUnique.length / uniqueCommits.length) * 100).toFixed(1))
          : 0,
      githubCalendarTotal: accCalendar,
      additions: accAdditions,
      deletions: accDeletions,
      monthlySeries: Array.from(accMonthMap.entries()).map(([month, v]) => ({
        month,
        ...v,
      })),
    };
  });

  // Repository analytics
  const repoCommitAgg = new Map<
    string,
    { shas: Set<string>; latest: string | null; additions: number; deletions: number }
  >();
  for (const c of filteredCommits) {
    const entry = repoCommitAgg.get(c.repositoryId) ?? {
      shas: new Set<string>(),
      latest: null,
      additions: 0,
      deletions: 0,
    };
    if (!entry.shas.has(c.sha)) {
      entry.shas.add(c.sha);
      entry.additions += c.additions ?? 0;
      entry.deletions += c.deletions ?? 0;
    }
    if (!entry.latest || c.authoredAt > entry.latest) {
      entry.latest = c.authoredAt;
    }
    repoCommitAgg.set(c.repositoryId, entry);
  }

  const repositoryAnalytics: RepositoryAnalytics[] = matchingRepos
    .map((repo) => {
      const agg = repoCommitAgg.get(repo.id);
      return {
        repository: repo,
        accountLogin: accountById.get(repo.githubAccountId)?.login ?? repo.ownerLogin,
        commitsInPeriod: agg?.shas.size ?? 0,
        publicOrPrivate: repo.isPrivate ? ("private" as const) : ("public" as const),
        latestCommitAt: agg?.latest ?? repo.pushedAt,
        additions: agg?.additions ?? 0,
        deletions: agg?.deletions ?? 0,
      };
    })
    .sort((a, b) => b.commitsInPeriod - a.commitsInPeriod);

  // Data warnings & intelligent insights (strictly factual)
  const dataWarnings: string[] = [];
  if (accounts.length === 0) {
    dataWarnings.push(
      "No GitHub accounts connected yet. Connect your accounts via GitHub OAuth to start syncing real public and private repository activity."
    );
  } else {
    const unsynced = enabledAccounts.filter((a) => !a.lastSyncedAt);
    if (unsynced.length > 0) {
      dataWarnings.push(
        `Pending initial sync for: ${unsynced.map((a) => `@${a.login}`).join(", ")}.`
      );
    }
    const lackingPrivate = enabledAccounts.filter((a) => a.includePrivate && !a.scopes.includes("repo"));
    if (lackingPrivate.length > 0) {
      dataWarnings.push(
        `Private repository scope ('repo') missing on: ${lackingPrivate.map((a) => `@${a.login}`).join(", ")}. Re-authorize with private access for complete activity.`
      );
    }
  }

  const insights: InsightObservation[] = [];
  if (uniqueCommits.length > 0) {
    if (monthlyGrowthPct !== null) {
      insights.push({
        id: "monthly-growth",
        category: "growth",
        severity: monthlyGrowthPct >= 0 ? "positive" : "neutral",
        title:
          monthlyGrowthPct >= 0
            ? `Coding activity increased ${monthlyGrowthPct}% vs previous month`
            : `Coding activity changed ${monthlyGrowthPct}% vs previous month`,
        detail: "Calculated from deduplicated authored commits in consecutive active calendar months.",
        metricValue: `${monthlyGrowthPct >= 0 ? "+" : ""}${monthlyGrowthPct}%`,
      });
    }

    const topRepo = repositoryAnalytics[0];
    if (topRepo && topRepo.commitsInPeriod > 0) {
      const share = Math.round((topRepo.commitsInPeriod / uniqueCommits.length) * 100);
      insights.push({
        id: "top-repo",
        category: "repository",
        severity: "neutral",
        title: `Most active repository: ${topRepo.repository.fullName}`,
        detail: `${topRepo.commitsInPeriod} unique authored commits (${share}% of filtered activity, ${topRepo.publicOrPrivate}).`,
        metricValue: `${topRepo.commitsInPeriod} commits`,
      });
    }

    const privatePct = Math.round((privateCommits / uniqueCommits.length) * 100);
    insights.push({
      id: "visibility-split",
      category: "visibility",
      severity: "neutral",
      title: `Private repositories accounted for ${privatePct}% of recorded commits`,
      detail: `${privateCommits.toLocaleString()} private vs ${publicCommits.toLocaleString()} public unique authored commits.`,
      metricValue: `${privatePct}% private`,
    });

    if (mostActiveWeekday) {
      insights.push({
        id: "peak-weekday",
        category: "cadence",
        severity: "neutral",
        title: `Most active on ${mostActiveWeekday.weekday}s`,
        detail: `${mostActiveWeekday.commits} commits (${mostActiveWeekday.percentage}% of total activity) in your selected timezone (${tz}).`,
        metricValue: mostActiveWeekday.weekday,
      });
    }

    if (commitsAttributedToOtherIdentity > 0) {
      insights.push({
        id: "alias-attribution",
        category: "attribution",
        severity: "warning",
        title: `${commitsAttributedToOtherIdentity} commits attributed via secondary Git identities`,
        detail: "Matched through verified aliases or committer identity where GitHub author ID was unlinked.",
        metricValue: `${commitsAttributedToOtherIdentity}`,
      });
    }

    if (duplicateObjectsCollapsed > 0) {
      insights.push({
        id: "dedup-info",
        category: "attribution",
        severity: "positive",
        title: `${duplicateObjectsCollapsed} duplicate commit objects collapsed`,
        detail: "Identical SHAs across forks, mirrors, or shared branches were deduplicated so totals are never inflated.",
        metricValue: `${duplicateObjectsCollapsed} collapsed`,
      });
    }
  } else if (accounts.length > 0) {
    insights.push({
      id: "no-commits-in-filter",
      category: "data_gap",
      severity: "warning",
      title: "No synced commits match the active filter selection",
      detail: "Trigger a sync in the Sync Center or widen your year, repository, or account filters.",
    });
  }

  return {
    filters,
    hasConnectedAccounts: accounts.length > 0,
    hasSyncedData: uniqueCommits.length > 0 || matchingRepos.length > 0,
    dataWarnings,
    metrics: {
      githubContributionCount,
      githubRestrictedContributionCount,
      uniqueAuthoredCommits: uniqueCommits.length,
      totalCommitObjects: commitsMatchingRepoAndBranch.filter((c) => {
        const parts = getLocalDateParts(c.authoredAt, tz);
        if (filters.year !== "all" && parts.year !== filters.year) return false;
        if (filters.dateFrom && parts.dateKey < filters.dateFrom) return false;
        if (filters.dateTo && parts.dateKey > filters.dateTo) return false;
        return true;
      }).length,
      commitsAuthoredByMe,
      commitsAttributedToOtherIdentity,
      deduplicatedDuplicatesCount: duplicateObjectsCollapsed,
    },
    executive: {
      totalCommits: uniqueCommits.length,
      publicCommits,
      privateCommits,
      totalRepositories: matchingRepos.length,
      activeRepositories: activeRepoIds.size,
      totalCodingDays,
      currentStreak,
      longestStreak,
      totalAdditions: hasAnyDiffStats ? totalAdditions : null,
      totalDeletions: hasAnyDiffStats ? totalDeletions : null,
      connectedAccountsCount: accounts.length,
      enabledAccountsCount: enabledAccounts.length,
    },
    heatmap,
    dailyTimeline,
    weeklyTimeline,
    monthlyTimeline,
    quarterlyTimeline,
    yearlyComparison,
    productivity,
    hourlyDistribution: hourlyBuckets,
    weekdayDistribution: weekdayBuckets,
    languageDistribution,
    commitMessageAnalysis,
    anomalies: anomalies.slice(0, 10),
    monthlyGrowthPct,
    insights,
    accounts: accountSummaries,
    repositories: repositoryAnalytics,
    availableLanguages,
    availableBranches,
    availableYears,
  };
}

export function computeWrappedData(params: {
  accounts: GitHubAccount[];
  repositories: RepositoryRecord[];
  commits: CommitRecord[];
  contributionDays: GitHubContributionDay[];
  year: number;
  timezone: string;
}): WrappedData {
  const analytics = computeDashboardAnalytics({
    accounts: params.accounts,
    repositories: params.repositories,
    commits: params.commits,
    contributionDays: params.contributionDays,
    filters: {
      year: params.year,
      accountIds: [],
      visibility: "all",
      includeMerges: true,
      timezone: params.timezone,
    },
  });

  const prevAnalytics = computeDashboardAnalytics({
    accounts: params.accounts,
    repositories: params.repositories,
    commits: params.commits,
    contributionDays: params.contributionDays,
    filters: {
      year: params.year - 1,
      accountIds: [],
      visibility: "all",
      includeMerges: true,
      timezone: params.timezone,
    },
  });

  const prevCommits = prevAnalytics.executive.totalCommits;
  const currCommits = analytics.executive.totalCommits;
  const yearOverYearGrowthPct =
    prevCommits > 0 ? Number((((currCommits - prevCommits) / prevCommits) * 100).toFixed(1)) : null;

  const topRepo = analytics.repositories[0];

  const monthlyJourney = MONTH_NAMES.map((label, idx) => {
    const key = `${params.year}-${String(idx + 1).padStart(2, "0")}`;
    const found = analytics.monthlyTimeline.find((m) => m.key === key);
    return {
      month: label,
      commits: found?.totalCommits ?? 0,
      publicCommits: found?.publicCommits ?? 0,
      privateCommits: found?.privateCommits ?? 0,
    };
  });

  return {
    year: params.year,
    availableYears: Array.from(
      new Set([2023, 2024, 2025, 2026, ...analytics.availableYears])
    ).sort((a, b) => b - a),
    hasData: currCommits > 0,
    totalCommits: currCommits,
    publicCommits: analytics.executive.publicCommits,
    privateCommits: analytics.executive.privateCommits,
    privatePercentage:
      currCommits > 0
        ? Number(((analytics.executive.privateCommits / currCommits) * 100).toFixed(1))
        : 0,
    mostProductiveMonth: analytics.productivity.mostProductiveMonth
      ? {
          label: analytics.productivity.mostProductiveMonth.label,
          commits: analytics.productivity.mostProductiveMonth.commits,
        }
      : null,
    longestStreak: analytics.executive.longestStreak,
    busiestDay: analytics.productivity.mostProductiveDay,
    topRepository:
      topRepo && topRepo.commitsInPeriod > 0
        ? {
            id: topRepo.repository.id,
            fullName: topRepo.repository.fullName,
            isPrivate: topRepo.repository.isPrivate,
            commits: topRepo.commitsInPeriod,
            primaryLanguage: topRepo.repository.primaryLanguage,
          }
        : null,
    accountBreakdown: analytics.accounts.map((a) => ({
      login: a.account.login,
      commits: a.uniqueCommits,
      percentage: a.sharePercentage,
      avatarUrl: a.account.avatarUrl,
    })),
    topLanguages: analytics.languageDistribution.slice(0, 6).map((l) => ({
      language: l.language,
      bytes: l.bytes,
      percentage: l.percentage,
    })),
    monthlyJourney,
    yearOverYearGrowthPct,
    previousYearCommits: prevCommits > 0 ? prevCommits : null,
    totalAdditions: analytics.executive.totalAdditions ?? 0,
    totalDeletions: analytics.executive.totalDeletions ?? 0,
    totalCodingDays: analytics.executive.totalCodingDays,
  };
}
