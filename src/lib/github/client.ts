export interface GitHubUserProfile {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  email: string | null;
  created_at: string;
}

export interface GitHubEmailEntry {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: string | null;
}

export interface GitHubRepoApi {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  visibility?: "public" | "private" | "internal";
  owner: { login: string };
  description: string | null;
  html_url: string;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
  permissions?: { pull?: boolean; push?: boolean; admin?: boolean };
}

export interface GitHubBranchApi {
  name: string;
  protected: boolean;
}

export interface GitHubGraphQLCommitNode {
  oid: string;
  messageHeadline: string;
  authoredDate: string;
  committedDate: string;
  additions: number;
  deletions: number;
  changedFilesIfAvailable: number | null;
  parents: { totalCount: number };
  author: {
    name: string | null;
    email: string | null;
    user: { login: string; databaseId: number } | null;
  } | null;
  committer: {
    name: string | null;
    email: string | null;
    user: { login: string; databaseId: number } | null;
  } | null;
}

export interface RateLimitState {
  remaining: number | null;
  resetAt: string | null;
  requestsMade: number;
}

export class GitHubApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly rateLimitRemaining: number | null = null
  ) {
    super(message);
    this.name = "GitHubApiError";
  }
}

export function parseLinkHeaderNext(header: string | null): string | null {
  if (!header) return null;
  const parts = header.split(",");
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

export class GitHubClient {
  public rateLimit: RateLimitState = {
    remaining: null,
    resetAt: null,
    requestsMade: 0,
  };

  constructor(private readonly accessToken: string) {}

  private updateRateLimitHeaders(headers: Headers) {
    const rem = headers.get("x-ratelimit-remaining");
    const reset = headers.get("x-ratelimit-reset");
    if (rem !== null) {
      const parsed = Number(rem);
      if (!Number.isNaN(parsed)) this.rateLimit.remaining = parsed;
    }
    if (reset !== null) {
      const epochSec = Number(reset);
      if (!Number.isNaN(epochSec)) {
        this.rateLimit.resetAt = new Date(epochSec * 1000).toISOString();
      }
    }
  }

  async rest<T>(urlOrPath: string, retries = 2): Promise<{ data: T; headers: Headers }> {
    const url = urlOrPath.startsWith("https://")
      ? urlOrPath
      : `https://api.github.com${urlOrPath}`;

    for (let attempt = 0; attempt <= retries; attempt++) {
      this.rateLimit.requestsMade += 1;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "DEVVERSE-Analytics/1.0",
        },
        cache: "no-store",
      });

      this.updateRateLimitHeaders(res.headers);

      if (res.status === 403 || res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after") ?? "0");
        if (attempt < retries && retryAfter > 0 && retryAfter <= 5) {
          await new Promise((r) => setTimeout(r, retryAfter * 1000));
          continue;
        }
        const text = await res.text();
        throw new GitHubApiError(
          `GitHub rate limit or permission error (${res.status}): ${text.slice(0, 200)}`,
          res.status,
          this.rateLimit.remaining
        );
      }

      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        continue;
      }

      if (!res.ok) {
        const text = await res.text();
        throw new GitHubApiError(
          `GitHub REST error ${res.status}: ${text.slice(0, 200)}`,
          res.status,
          this.rateLimit.remaining
        );
      }

      const data = (await res.json()) as T;
      return { data, headers: res.headers };
    }

    throw new GitHubApiError("Exceeded retry attempts calling GitHub REST API.", 500);
  }

  async paginateRest<T>(initialPath: string, maxPages = 50): Promise<T[]> {
    const items: T[] = [];
    let nextUrl: string | null = initialPath;
    let page = 0;

    while (nextUrl && page < maxPages) {
      const { data, headers } = await this.rest<T[]>(nextUrl);
      items.push(...data);
      nextUrl = parseLinkHeaderNext(headers.get("link"));
      page += 1;
    }
    return items;
  }

  async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    this.rateLimit.requestsMade += 1;
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "DEVVERSE-Analytics/1.0",
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
    });

    this.updateRateLimitHeaders(res.headers);

    if (!res.ok) {
      const text = await res.text();
      throw new GitHubApiError(
        `GitHub GraphQL error ${res.status}: ${text.slice(0, 200)}`,
        res.status,
        this.rateLimit.remaining
      );
    }

    const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (json.errors && json.errors.length > 0 && !json.data) {
      throw new GitHubApiError(
        `GitHub GraphQL query error: ${json.errors.map((e) => e.message).join("; ")}`,
        422,
        this.rateLimit.remaining
      );
    }
    if (!json.data) {
      throw new GitHubApiError("Empty GraphQL response from GitHub.", 500);
    }
    return json.data;
  }

  async getAuthenticatedUser(): Promise<{ profile: GitHubUserProfile; scopes: string[] }> {
    const { data, headers } = await this.rest<GitHubUserProfile>("/user");
    const scopesHeader = headers.get("x-oauth-scopes") ?? "";
    const scopes = scopesHeader
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return { profile: data, scopes };
  }

  async getVerifiedEmails(): Promise<string[]> {
    try {
      const { data } = await this.rest<GitHubEmailEntry[]>("/user/emails");
      return data.filter((e) => e.verified).map((e) => e.email.toLowerCase());
    } catch {
      return [];
    }
  }

  async listAccessibleRepositories(includePrivate: boolean): Promise<GitHubRepoApi[]> {
    const visibility = includePrivate ? "all" : "public";
    return this.paginateRest<GitHubRepoApi>(
      `/user/repos?visibility=${visibility}&affiliation=owner,collaborator,organization_member&sort=pushed&per_page=100`,
      50
    );
  }

  async getRepoLanguages(owner: string, repo: string): Promise<Record<string, number>> {
    try {
      const { data } = await this.rest<Record<string, number>>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`
      );
      return data;
    } catch {
      return {};
    }
  }

  async getRepoBranches(owner: string, repo: string): Promise<GitHubBranchApi[]> {
    try {
      return await this.paginateRest<GitHubBranchApi>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`,
        10
      );
    } catch {
      return [];
    }
  }

  async getContributorsCount(owner: string, repo: string): Promise<number | null> {
    try {
      const { data, headers } = await this.rest<unknown[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=1&anon=false`
      );
      const link = headers.get("link");
      if (link) {
        const lastMatch = link.match(/[?&]page=(\d+)>;\s*rel="last"/);
        if (lastMatch) return Number(lastMatch[1]);
      }
      return Array.isArray(data) ? data.length : null;
    } catch {
      return null;
    }
  }

  async getContributionCalendarWindow(
    login: string,
    fromIso: string,
    toIso: string
  ): Promise<{
    restrictedContributionsCount: number;
    days: { date: string; contributionCount: number }[];
  }> {
    const query = `
      query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            restrictedContributionsCount
            contributionCalendar {
              weeks {
                contributionDays {
                  date
                  contributionCount
                }
              }
            }
          }
        }
      }
    `;
    const data = await this.graphql<{
      user: {
        contributionsCollection: {
          restrictedContributionsCount: number;
          contributionCalendar: {
            weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
          };
        };
      } | null;
    }>(query, { login, from: fromIso, to: toIso });

    const collection = data.user?.contributionsCollection;
    if (!collection) {
      return { restrictedContributionsCount: 0, days: [] };
    }
    const days = collection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
    return {
      restrictedContributionsCount: collection.restrictedContributionsCount,
      days,
    };
  }

  async fetchBranchCommitsGraphQL(params: {
    owner: string;
    name: string;
    branch: string;
    sinceIso?: string | null;
    maxPages?: number;
  }): Promise<GitHubGraphQLCommitNode[]> {
    const query = `
      query($owner: String!, $name: String!, $qualifiedName: String!, $since: GitTimestamp, $after: String) {
        repository(owner: $owner, name: $name) {
          ref(qualifiedName: $qualifiedName) {
            target {
              ... on Commit {
                history(first: 100, since: $since, after: $after) {
                  pageInfo {
                    hasNextPage
                    endCursor
                  }
                  nodes {
                    oid
                    messageHeadline
                    authoredDate
                    committedDate
                    additions
                    deletions
                    changedFilesIfAvailable
                    parents(first: 2) {
                      totalCount
                    }
                    author {
                      name
                      email
                      user {
                        login
                        databaseId
                      }
                    }
                    committer {
                      name
                      email
                      user {
                        login
                        databaseId
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `;

    const nodes: GitHubGraphQLCommitNode[] = [];
    let after: string | null = null;
    const maxPages = params.maxPages ?? 25;

    interface BranchHistoryResponse {
      repository: {
        ref: {
          target: {
            history?: {
              pageInfo: { hasNextPage: boolean; endCursor: string | null };
              nodes: GitHubGraphQLCommitNode[];
            };
          } | null;
        } | null;
      } | null;
    }

    for (let page = 0; page < maxPages; page++) {
      const data: BranchHistoryResponse = await this.graphql<BranchHistoryResponse>(query, {
        owner: params.owner,
        name: params.name,
        qualifiedName: `refs/heads/${params.branch}`,
        since: params.sinceIso ?? null,
        after,
      });

      const history = data.repository?.ref?.target?.history;
      if (!history) break;

      nodes.push(...history.nodes);
      if (!history.pageInfo.hasNextPage || !history.pageInfo.endCursor) break;
      after = history.pageInfo.endCursor;
    }

    return nodes;
  }

  async fetchBranchCommitsRestFallback(params: {
    owner: string;
    name: string;
    branch: string;
    sinceIso?: string | null;
  }): Promise<GitHubGraphQLCommitNode[]> {
    const sinceQuery = params.sinceIso ? `&since=${encodeURIComponent(params.sinceIso)}` : "";
    const items = await this.paginateRest<{
      sha: string;
      commit: {
        message: string;
        author: { name?: string; email?: string; date?: string } | null;
        committer: { name?: string; email?: string; date?: string } | null;
      };
      author: { login?: string; id?: number } | null;
      committer: { login?: string; id?: number } | null;
      parents: { sha: string }[];
    }>(
      `/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.name)}/commits?sha=${encodeURIComponent(params.branch)}&per_page=100${sinceQuery}`,
      20
    );

    return items.map((item) => ({
      oid: item.sha,
      messageHeadline: (item.commit.message ?? "").split("\n")[0] ?? "",
      authoredDate: item.commit.author?.date ?? item.commit.committer?.date ?? new Date().toISOString(),
      committedDate: item.commit.committer?.date ?? item.commit.author?.date ?? new Date().toISOString(),
      additions: 0,
      deletions: 0,
      changedFilesIfAvailable: null,
      parents: { totalCount: item.parents?.length ?? 1 },
      author: {
        name: item.commit.author?.name ?? null,
        email: item.commit.author?.email ?? null,
        user:
          item.author?.login && item.author?.id
            ? { login: item.author.login, databaseId: item.author.id }
            : null,
      },
      committer: {
        name: item.commit.committer?.name ?? null,
        email: item.commit.committer?.email ?? null,
        user:
          item.committer?.login && item.committer?.id
            ? { login: item.committer.login, databaseId: item.committer.id }
            : null,
      },
    }));
  }
}
