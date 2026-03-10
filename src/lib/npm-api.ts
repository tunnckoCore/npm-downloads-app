const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

export interface DownloadsData {
  daily: Map<string, number>;
  total: number;
}

export interface PackageData {
  name: string;
  totalDownloads: number;
  dailyAverage: number;
}

export interface AuthorData {
  packages: PackageData[];
  downloads: {
    weekly: { date: string; downloads: number }[];
    monthly: { date: string; downloads: number }[];
    yearly: { date: string; downloads: number }[];
  };
}

export interface CachedData {
  data: AuthorData | null;
  cachedAt: number;
}

function getCacheKey(
  mode: "author" | "package",
  identifier: string,
  startDate: string,
  endDate: string,
): string {
  return `npm_${mode}_${identifier}_${startDate}_${endDate}`;
}

export function getCachedData(
  mode: "author" | "package",
  identifier: string,
  startDate: string,
  endDate: string,
): AuthorData | null {
  const key = getCacheKey(mode, identifier, startDate, endDate);
  const cached = localStorage.getItem(key);

  if (!cached) return null;

  try {
    const { data, cachedAt }: CachedData = JSON.parse(cached);
    if (Date.now() - cachedAt > CACHE_DURATION) {
      localStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function setCachedData(
  mode: "author" | "package",
  identifier: string,
  startDate: string,
  endDate: string,
  data: AuthorData,
): void {
  const key = getCacheKey(mode, identifier, startDate, endDate);
  const cacheEntry: CachedData = {
    data,
    cachedAt: Date.now(),
  };
  localStorage.setItem(key, JSON.stringify(cacheEntry));
}

const THROTTLE_MS = 1500;

async function throttle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, THROTTLE_MS));
}

function getIsoWeek(dateStr: string): string {
  const d = new Date(dateStr);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${d.getUTCFullYear()}-W${weekNo.toString().padStart(2, "0")}`;
}

function getYearChunks(startDate: string, endDate: string): string[] {
  const chunks: string[] = [];
  const start = new Date(startDate);
  const end = new Date(endDate);

  let current = new Date(start.getFullYear(), 0, 1);
  const endOfEnd = new Date(end.getFullYear(), 11, 31);

  while (current <= endOfEnd) {
    const chunkStart = current.toISOString().slice(0, 10);
    let chunkEnd: string;

    if (
      current.getFullYear() === start.getFullYear() &&
      current.getFullYear() === end.getFullYear()
    ) {
      chunkEnd = endDate;
    } else if (current.getFullYear() === start.getFullYear()) {
      chunkEnd = `${current.getFullYear()}-12-31`;
    } else if (current.getFullYear() === end.getFullYear()) {
      chunkEnd = endDate;
    } else {
      chunkEnd = `${current.getFullYear()}-12-31`;
    }

    chunks.push(`${chunkStart}:${chunkEnd}`);
    current = new Date(current.getFullYear() + 1, 0, 1);
  }

  return chunks;
}

async function fetchWithRetry(url: string, maxRetries = 3): Promise<unknown> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(url);

      if (res.status === 404) {
        return null;
      }

      if (res.status === 429 || res.status >= 500) {
        const wait = 2 ** i * 1000 + Math.random() * 500;
        console.log(`Rate limit hit, waiting ${Math.round(wait / 1000)}s...`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      return await res.json();
    } catch {
      if (i === maxRetries - 1) {
        console.error(`Failed after ${maxRetries} tries:`, url);
        return null;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return null;
}

export async function fetchAuthorPackages(username: string): Promise<string[]> {
  const packages: string[] = [];
  let from = 0;

  while (true) {
    const res = await fetch(
      `https://registry.npmjs.org/-/v1/search?text=maintainer:${username}&size=250&from=${from}`,
    );

    if (!res.ok) {
      throw new Error(`Failed to fetch packages: ${res.status}`);
    }

    const data = await res.json();

    if (!data.objects || data.objects.length === 0) {
      break;
    }

    const batch = data.objects
      .map((obj: { package: { name: string } }) => obj.package.name)
      .filter((name: string) => !name.startsWith("@"));

    packages.push(...batch);

    from += 250;
    if (from >= data.total) {
      break;
    }
  }

  return packages;
}

export async function fetchPackageDownloads(
  packageName: string,
  startDate: string,
  endDate: string,
  onProgress?: (current: number, total: number) => void,
): Promise<DownloadsData> {
  const daily = new Map<string, number>();
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffMonths =
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30);

  let chunks: string[];
  if (diffMonths <= 18) {
    chunks = [`${startDate}:${endDate}`];
  } else {
    chunks = getYearChunks(startDate, endDate);
  }

  for (let i = 0; i < chunks.length; i++) {
    const url = `https://api.npmjs.org/downloads/range/${chunks[i]}/${packageName}`;
    const data = (await fetchWithRetry(url)) as {
      downloads?: Array<{ day: string; downloads: number }>;
    } | null;

    if (data?.downloads) {
      for (const day of data.downloads) {
        if (day.day && day.downloads !== undefined) {
          daily.set(day.day, (daily.get(day.day) || 0) + day.downloads);
        }
      }
    }

    onProgress?.(i + 1, chunks.length);

    if (i < chunks.length - 1) {
      await throttle();
    }
  }

  let total = 0;
  daily.forEach((count) => {
    total += count;
  });

  return { daily, total };
}

export async function fetchAuthorDownloads(
  username: string,
  startDate: string,
  endDate: string,
  onProgress?: (current: number, total: number, packageName?: string) => void,
): Promise<AuthorData> {
  const packages = await fetchAuthorPackages(username);

  const allDaily = new Map<string, number>();
  const packageTotals = new Map<string, number>();

  const BATCH_SIZE = 50;

  for (let i = 0; i < packages.length; i += BATCH_SIZE) {
    const batch = packages.slice(i, i + BATCH_SIZE);
    const batchStr = batch.join(",");

    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffMonths =
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30);

    let chunks: string[];
    if (diffMonths <= 18) {
      chunks = [`${startDate}:${endDate}`];
    } else {
      chunks = getYearChunks(startDate, endDate);
    }

    for (const chunk of chunks) {
      const url = `https://api.npmjs.org/downloads/range/${chunk}/${batchStr}`;
      const data = await fetchWithRetry(url);

      if (!data) continue;

      const pkgsData = batch.length > 1 ? Object.values(data) : [data];

      for (const pkgData of pkgsData as Array<{
        package: string;
        downloads: Array<{ day: string; downloads: number }>;
      }>) {
        if (!pkgData?.downloads) continue;

        const pkgName = pkgData.package || batch[0];

        for (const day of pkgData.downloads) {
          if (day.day && day.downloads !== undefined) {
            allDaily.set(day.day, (allDaily.get(day.day) || 0) + day.downloads);
            packageTotals.set(
              pkgName,
              (packageTotals.get(pkgName) || 0) + day.downloads,
            );
          }
        }
      }
    }

    onProgress?.(
      Math.min(i + BATCH_SIZE, packages.length),
      packages.length,
      batch[batch.length - 1],
    );

    if (i + BATCH_SIZE < packages.length) {
      await throttle();
    }
  }

  const sortedDates = [...allDaily.keys()].sort();

  const weekly = new Map<string, number>();
  const monthly = new Map<string, number>();
  const yearly = new Map<string, number>();

  for (const date of sortedDates) {
    const count = allDaily.get(date)!;

    const yearKey = date.slice(0, 4);
    yearly.set(yearKey, (yearly.get(yearKey) || 0) + count);

    const monthKey = date.slice(0, 7);
    monthly.set(monthKey, (monthly.get(monthKey) || 0) + count);

    const weekKey = getIsoWeek(date);
    weekly.set(weekKey, (weekly.get(weekKey) || 0) + count);
  }

  const daysInRange = Math.max(
    1,
    (new Date(endDate).getTime() - new Date(startDate).getTime()) /
      (1000 * 60 * 60 * 24),
  );

  const packageData: PackageData[] = Array.from(packageTotals.entries())
    .map(([name, total]) => ({
      name,
      totalDownloads: total,
      dailyAverage: Math.round(total / daysInRange),
    }))
    .sort((a, b) => b.totalDownloads - a.totalDownloads);

  return {
    packages: packageData,
    downloads: {
      weekly: Array.from(weekly.entries()).map(([date, downloads]) => ({
        date,
        downloads,
      })),
      monthly: Array.from(monthly.entries()).map(([date, downloads]) => ({
        date,
        downloads,
      })),
      yearly: Array.from(yearly.entries()).map(([date, downloads]) => ({
        date,
        downloads,
      })),
    },
  };
}
