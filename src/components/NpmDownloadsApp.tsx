import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
  ResponsiveContainer,
  ReferenceArea,
} from "recharts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  fetchAuthorDownloads,
  fetchPackageDownloads,
  type AuthorData,
} from "@/lib/npm-api";
import { Loader2 } from "lucide-react";

type Mode = "author" | "package";
type Period = "weekly" | "monthly" | "yearly";

const chartConfig = {
  downloads: {
    label: "Downloads",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

interface DownloadsChartWithZoomProps {
  data: { date: string; downloads: number }[];
  period: Period;
}

function DownloadsChartWithZoom({ data, period }: DownloadsChartWithZoomProps) {
  const [domain, setDomain] = useState<[string, string] | null>(null);
  const [refArea, setRefArea] = useState<{
    left: string;
    right: string;
  } | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);

  const formatXAxis = (date: string) => {
    if (period === "yearly") return date;
    if (period === "monthly") return date.slice(5);
    return date.slice(2);
  };

  const visibleData = domain
    ? data.filter((d) => d.date >= domain[0] && d.date <= domain[1])
    : data;

  const handleMouseDown = (e: { activeLabel?: string } | null | undefined) => {
    if (e && e.activeLabel) {
      setRefArea({ left: e.activeLabel, right: e.activeLabel });
      setIsSelecting(true);
    }
  };

  const handleMouseMove = (e: { activeLabel?: string } | null | undefined) => {
    if (isSelecting && e && e.activeLabel && refArea) {
      setRefArea({ ...refArea, right: e.activeLabel });
    }
  };

  const handleMouseUp = () => {
    if (refArea && refArea.left !== refArea.right) {
      const [start, end] =
        refArea.left < refArea.right
          ? [refArea.left, refArea.right]
          : [refArea.right, refArea.left];
      setDomain([start, end]);
    }
    setRefArea(null);
    setIsSelecting(false);
  };

  const handleReset = () => {
    setDomain(null);
  };

  return (
    <div className="relative w-full h-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={visibleData}
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.3} />
          <XAxis
            dataKey="date"
            tickFormatter={formatXAxis}
            tickLine={false}
            axisLine={false}
            tickMargin={12}
            minTickGap={30}
            type="category"
            allowDataOverflow
            {...(domain ? { domain } : {})}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => {
              if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
              if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
              return value.toString();
            }}
            width={50}
          />
          <ChartTooltip
            cursor={{ stroke: "var(--chart-1)", strokeWidth: 1, strokeDasharray: "4 4" }}
            content={
              <ChartTooltipContent
                indicator="line"
                formatter={(value) =>
                  new Intl.NumberFormat("en-US").format(Number(value))
                }
              />
            }
          />
          <Area
            dataKey="downloads"
            type="monotone"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="var(--chart-1)"
            fillOpacity={0.1}
            isAnimationActive={false}
          />
          {refArea && refArea.left !== refArea.right && (
            <ReferenceArea
              x1={refArea.left}
              x2={refArea.right}
              strokeOpacity={0.3}
              fill="var(--chart-1)"
              fillOpacity={0.2}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
      {domain && (
        <button
          onClick={handleReset}
          className="absolute top-2 right-2 text-xs border border-border bg-background px-2 py-1 rounded-sm hover:bg-muted text-muted-foreground transition-colors"
        >
          Reset zoom
        </button>
      )}
    </div>
  );
}

interface PackagesTableProps {
  packages: {
    name: string;
    totalDownloads: number;
    dailyAverage: number;
  }[];
}

function PackagesTable({ packages }: PackagesTableProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-sm font-medium text-foreground">
        Package Breakdown
      </h2>
      <div className="border border-border rounded-md overflow-hidden bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 border-b border-border">
            <tr>
              <th className="text-left p-3 font-medium text-muted-foreground">Package</th>
              <th className="text-right p-3 font-medium text-muted-foreground">Total</th>
              <th className="text-right p-3 font-medium text-muted-foreground">Daily Avg</th>
            </tr>
          </thead>
          <tbody>
            {packages.map((pkg) => (
              <tr key={pkg.name} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                <td className="p-3 text-left font-mono text-xs">{pkg.name}</td>
                <td className="p-3 text-right">
                  {pkg.totalDownloads.toLocaleString()}
                </td>
                <td className="p-3 text-right text-muted-foreground">
                  {pkg.dailyAverage.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function fetchDownloads(
  mode: Mode,
  identifier: string,
  startDate: string,
  endDate: string,
): Promise<AuthorData> {
  if (mode === "author") {
    return fetchAuthorDownloads(identifier, startDate, endDate);
  }

  const result = await fetchPackageDownloads(identifier, startDate, endDate);

  const daysInRange = Math.max(
    1,
    (new Date(endDate).getTime() - new Date(startDate).getTime()) /
      (1000 * 60 * 60 * 24),
  );

  const monthly = new Map<string, number>();
  const yearly = new Map<string, number>();
  const weekly = new Map<string, number>();

  result.daily.forEach((count, date) => {
    const monthKey = date.slice(0, 7);
    monthly.set(monthKey, (monthly.get(monthKey) || 0) + count);

    const yearKey = date.slice(0, 4);
    yearly.set(yearKey, (yearly.get(yearKey) || 0) + count);

    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(
      ((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
    );
    const weekKey = `${d.getUTCFullYear()}-W${weekNo
      .toString()
      .padStart(2, "0")}`;
    weekly.set(weekKey, (weekly.get(weekKey) || 0) + count);
  });

  return {
    packages: [
      {
        name: identifier,
        totalDownloads: result.total,
        dailyAverage: Math.round(result.total / daysInRange),
      },
    ],
    downloads: {
      weekly: Array.from(weekly.entries())
        .map(([date, downloads]) => ({ date, downloads }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      monthly: Array.from(monthly.entries())
        .map(([date, downloads]) => ({ date, downloads }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      yearly: Array.from(yearly.entries())
        .map(([date, downloads]) => ({ date, downloads }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    },
  };
}

export function NpmDownloadsApp() {
  const [mode, setMode] = useState<Mode>("author");
  const [searchValue, setSearchValue] = useState("");
  const [period, setPeriod] = useState<Period>("monthly");
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 2);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().slice(0, 10);
  });
  const [queryParams, setQueryParams] = useState<{
    mode: Mode;
    identifier: string;
    startDate: string;
    endDate: string;
  } | null>(null);

  const { data, isLoading, isError, error, isFetching } = useQuery({
    queryKey: queryParams
      ? [
          "npm-downloads",
          queryParams.mode,
          queryParams.identifier,
          queryParams.startDate,
          queryParams.endDate,
        ]
      : ["npm-downloads", "idle"],
    queryFn: () =>
      queryParams
        ? fetchDownloads(
            queryParams.mode,
            queryParams.identifier,
            queryParams.startDate,
            queryParams.endDate,
          )
        : Promise.reject("No query params"),
    enabled: !!queryParams,
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60 * 24,
  });

  const currentData = useMemo(() => {
    if (!data) return [];
    return data.downloads[period];
  }, [data, period]);

  const totalDownloads = useMemo(() => {
    if (!data) return 0;
    return data.packages.reduce((sum, p) => sum + p.totalDownloads, 0);
  }, [data]);

  const handleSearch = useCallback(() => {
    if (searchValue.trim()) {
      setQueryParams({
        mode,
        identifier: searchValue.trim(),
        startDate,
        endDate,
      });
    }
  }, [mode, searchValue, startDate, endDate]);

  const handleSearchValueChange = useCallback((value: string) => {
    setSearchValue(value);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground p-6 md:p-12 font-sans">
      <div className="w-full max-w-4xl mx-auto space-y-8">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            npm Downloads
          </h1>
          <p className="text-muted-foreground text-sm">
            Download statistics for npm packages and authors
          </p>
        </header>

        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex items-center gap-1 border border-border p-1 rounded-md bg-muted/20">
            <Button
              variant={mode === "author" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-3 text-xs rounded-sm shadow-none"
              onClick={() => setMode("author")}
            >
              Author
            </Button>
            <Button
              variant={mode === "package" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-3 text-xs rounded-sm shadow-none"
              onClick={() => setMode("package")}
            >
              Package
            </Button>
          </div>

          <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="text"
              placeholder={
                mode === "author" ? "Enter npm username" : "Enter package name"
              }
              value={searchValue}
              onChange={(e) => handleSearchValueChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || (e.key === "Enter" && e.ctrlKey)) {
                  handleSearch();
                }
              }}
              className="flex-1 min-w-[200px] h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
            />
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary shadow-sm text-foreground"
              />
              <span className="text-muted-foreground text-sm">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary shadow-sm text-foreground"
              />
            </div>
            <Button
              onClick={handleSearch}
              disabled={isFetching || !searchValue.trim()}
              size="sm"
              className="h-9 px-4 rounded-md shadow-sm"
            >
              {isFetching ? "Loading..." : "Search"}
            </Button>
          </div>
        </div>

        {isFetching && (
          <div className="flex flex-col items-center justify-center py-20 space-y-6 animate-in fade-in duration-500">
            <div className="relative flex items-center justify-center w-16 h-16">
              <div className="absolute inset-0 rounded-full border-t-2 border-primary animate-spin opacity-80" style={{ animationDuration: '1s' }}></div>
              <div className="absolute inset-2 rounded-full border-r-2 border-primary animate-spin opacity-50" style={{ animationDuration: '1.5s', animationDirection: 'reverse' }}></div>
              <div className="absolute inset-4 rounded-full border-b-2 border-primary animate-spin opacity-30" style={{ animationDuration: '2s' }}></div>
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
            </div>
            <div className="flex flex-col items-center space-y-1">
              <div className="text-lg font-medium tracking-tight text-foreground/80">
                Crunching npm data...
              </div>
              <div className="text-xs text-muted-foreground animate-pulse">
                Fetching records from the registry. This might take a moment.
              </div>
            </div>
          </div>
        )}

        {isError && (
          <div className="text-sm text-destructive bg-destructive/10 p-4 rounded-md border border-destructive/20 mt-8">
            Error:{" "}
            {error instanceof Error ? error.message : "Failed to fetch data"}
          </div>
        )}

        {data && !isFetching && (
          <div className="space-y-8 pt-6 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-3xl font-semibold tracking-tight">
                  {totalDownloads.toLocaleString()}
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  Total downloads • {data.packages.length} package(s)
                </div>
              </div>

              <Tabs
                value={period}
                onValueChange={(v) => setPeriod(v as Period)}
              >
                <TabsList className="h-8 border border-border bg-muted/20 p-0.5 rounded-md">
                  <TabsTrigger value="weekly" className="h-6 text-xs rounded-sm shadow-none">
                    Weekly
                  </TabsTrigger>
                  <TabsTrigger value="monthly" className="h-6 text-xs rounded-sm shadow-none">
                    Monthly
                  </TabsTrigger>
                  <TabsTrigger value="yearly" className="h-6 text-xs rounded-sm shadow-none">
                    Yearly
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="border border-border rounded-md p-4 sm:p-6 bg-card shadow-sm h-[350px]">
              <ChartContainer config={chartConfig} className="w-full h-full">
                <DownloadsChartWithZoom data={currentData} period={period} />
              </ChartContainer>
            </div>

            {mode === "author" && data.packages.length > 0 && (
              <PackagesTable packages={data.packages} />
            )}
          </div>
        )}

        {!data && !isLoading && !isError && !isFetching && (
          <div className="text-center text-muted-foreground py-20 border border-dashed border-border rounded-md bg-muted/10">
            <p className="text-sm">Enter a username or package name to view downloads</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default NpmDownloadsApp;
