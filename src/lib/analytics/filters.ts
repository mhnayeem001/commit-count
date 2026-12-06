import { z } from "zod";
import type { GlobalFilters } from "@/lib/types";

const filterQuerySchema = z.object({
  year: z.string().optional(),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  accounts: z.string().optional(),
  repositoryId: z.string().optional(),
  visibility: z.enum(["all", "public", "private"]).default("all"),
  language: z.string().optional(),
  branch: z.string().optional(),
  includeMerges: z.enum(["true", "false"]).default("true"),
  timezone: z.string().default("UTC"),
});

export function parseFiltersFromUrl(url: URL, fallbackTimezone = "UTC"): GlobalFilters {
  const raw = Object.fromEntries(url.searchParams.entries());
  const parsed = filterQuerySchema.safeParse({
    ...raw,
    timezone: raw.timezone || fallbackTimezone,
  });

  const currentYear = new Date().getUTCFullYear();
  if (!parsed.success) {
    return {
      year: currentYear,
      accountIds: [],
      visibility: "all",
      includeMerges: true,
      timezone: fallbackTimezone,
    };
  }

  const data = parsed.data;
  let year: number | "all" = currentYear;
  if (data.year === "all") {
    year = "all";
  } else if (data.year) {
    const n = Number(data.year);
    if (!Number.isNaN(n) && n >= 2008 && n <= currentYear + 5) {
      year = n;
    }
  }

  const accountIds = data.accounts
    ? data.accounts
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return {
    year,
    dateFrom: data.dateFrom,
    dateTo: data.dateTo,
    accountIds,
    repositoryId: data.repositoryId || undefined,
    visibility: data.visibility,
    language: data.language || undefined,
    branch: data.branch || undefined,
    includeMerges: data.includeMerges !== "false",
    timezone: data.timezone || fallbackTimezone,
  };
}
