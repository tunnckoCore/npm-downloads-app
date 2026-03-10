const USERNAME = "tunnckocore";
const START_YEAR = 2015;
const CURRENT_YEAR = new Date().getFullYear();

const BULK_BATCH_SIZE = 50;

async function getMaintainerPackages(username: string): Promise<string[]> {
  console.log(`🔍 Finding non-scoped packages for ${username}...`);
  const packages: string[] = [];
  let from = 0;

  while (true) {
    const res = await fetch(
      `https://registry.npmjs.org/-/v1/search?text=maintainer:${username}&size=250&from=${from}`
    );
    const data = await res.json();

    if (!data.objects || data.objects.length === 0) {
      break;
    }

    const batch = data.objects
      .map((obj: any) => obj.package.name)
      .filter((name: string) => !name.startsWith("@")); // Crucial: Bulk API fails on scoped packages

    packages.push(...batch);

    from += 250;
    if (from >= data.total) {
      break;
    }
  }

  console.log(`✅ Found ${packages.length} standard packages.`);
  return packages;
}

function getYearlyChunks(startYear: number, endYear: number): string[] {
  const chunks = [];
  const today = new Date().toISOString().slice(0, 10);

  for (let year = startYear; year <= endYear; year++) {
    const fromDate = `${year}-01-01`;
    const toDate = year === endYear ? today : `${year}-12-31`;
    chunks.push(`${fromDate}:${toDate}`);
  }
  return chunks;
}

function getIsoWeek(dateStr: string): string {
  const d = new Date(dateStr);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${d.getUTCFullYear()}-W${weekNo.toString().padStart(2, "0")}`;
}

// Restored and adapted for the Bulk API
async function fetchWithRetry(url: string, maxRetries = 7): Promise<any> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(url);

      // 404 in bulk usually means NONE of the requested packages existed in that time range. Safe to skip.
      if (res.status === 404) {
        return null;
      }

      if (res.status === 429 || res.status >= 500) {
        // Exponential backoff + jitter
        const wait = 2 ** i * 1000 + Math.random() * 500;
        console.log(
          `\n⚠️ NPM Rate Limit/Error hit! Pausing for ${Math.round(wait / 1000)}s...`
        );
        await Bun.sleep(wait);
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data.error) {
        return null;
      }
      return data;
    } catch {
      if (i === maxRetries - 1) {
        console.log(
          `\n❌ Completely failed to fetch ${url} after ${maxRetries} tries.`
        );
        return null;
      }
      await Bun.sleep(1000); // Wait 1s on standard network hiccups before retrying
    }
  }
}

async function run() {
  const packages = await getMaintainerPackages(USERNAME);
  const dateChunks = getYearlyChunks(START_YEAR, CURRENT_YEAR);
  const dailyTotals = new Map<string, number>();

  console.log(
    `⏳ Fetching massive download history using BULK API + Retries...`
  );

  let processedCount = 0;

  for (let i = 0; i < packages.length; i += BULK_BATCH_SIZE) {
    const batch = packages.slice(i, i + BULK_BATCH_SIZE);
    const bulkPkgString = batch.join(",");

    for (const chunk of dateChunks) {
      const url = `https://api.npmjs.org/downloads/range/${chunk}/${bulkPkgString}`;
      const data = await fetchWithRetry(url);

      if (!data) {
        continue;
      }

      // NPM Bulk API quirk: multiple packages return an object of objects. A single package returns just the object.
      const packagesData = batch.length > 1 ? Object.values(data) : [data];

      for (const pkgData of packagesData as any[]) {
        if (!pkgData || !pkgData.downloads) {
          continue;
        }

        for (const dayData of pkgData.downloads) {
          if (!dayData.day || dayData.downloads === undefined) {
            continue;
          }
          const currentTotal = dailyTotals.get(dayData.day) || 0;
          dailyTotals.set(dayData.day, currentTotal + dayData.downloads);
        }
      }

      // Tiny breather between years to pace the requests
      await Bun.sleep(50);
    }

    processedCount += batch.length;
    process.stdout.write(
      `\r✅ Progress: ${processedCount} / ${packages.length} packages processed safely`
    );
  }

  console.log("\n\n📊 Crunching Numbers...\n");

  let grandTotal = 0;
  const yearly = new Map<string, number>();
  const monthly = new Map<string, number>();
  const weekly = new Map<string, number>();

  const sortedDates = [...dailyTotals.keys()].toSorted();

  for (const date of sortedDates) {
    const count = dailyTotals.get(date)!;
    grandTotal += count;

    // Yearly
    const yearKey = date.slice(0, 4);
    yearly.set(yearKey, (yearly.get(yearKey) || 0) + count);

    // Monthly
    const monthKey = date.slice(0, 7);
    monthly.set(monthKey, (monthly.get(monthKey) || 0) + count);

    // Weekly
    const weekKey = getIsoWeek(date);
    weekly.set(weekKey, (weekly.get(weekKey) || 0) + count);
  }

  // --- CSV GENERATION ---
  let yearlyCsv = "Year,Downloads\n";
  yearly.forEach((count, year) => {
    yearlyCsv += `${year},${count}\n`;
  });
  await Bun.write("yearly_downloads.csv", yearlyCsv);

  let monthlyCsv = "Month,Downloads\n";
  monthly.forEach((count, month) => {
    monthlyCsv += `${month},${count}\n`;
  });
  await Bun.write("monthly_downloads.csv", monthlyCsv);

  let weeklyCsv = "Week,Downloads\n";
  weekly.forEach((count, week) => {
    weeklyCsv += `${week},${count}\n`;
  });
  await Bun.write("weekly_downloads.csv", weeklyCsv);

  console.log("✅ Created: yearly_downloads.csv");
  console.log("✅ Created: monthly_downloads.csv");
  console.log("✅ Created: weekly_downloads.csv");
  console.log("\n=======================================");
  console.log(`🏆 TRUE GRAND TOTAL: ${grandTotal.toLocaleString()} downloads`);
  console.log("=======================================\n");
}

run();
