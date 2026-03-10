import { useState, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

  const handleMouseDown = (e: any) => {
    if (e && e.activeLabel) {
      setRefArea({ left: e.activeLabel, right: e.activeLabel });
      setIsSelecting(true);
    }
  };

  const handleMouseMove = (e: any) => {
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
    <div className="relative">
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart
          data={visibleData}
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <defs>
            <linearGradient id="downloadsGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.4} />
              <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tickFormatter={formatXAxis}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={30}
            type="category"
            allowDataOverflow
            domain={domain || ["dataMin", "dataMax"]}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickFormatter={(value) => {
              if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
              if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
              return value.toString();
            }}
            width={70}
          />
          <ChartTooltip
            cursor={{ stroke: "var(--chart-1)", strokeWidth: 1 }}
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
            fill="url(#downloadsGradient)"
            isAnimationActive={false}
          />
          {refArea && refArea.left !== refArea.right && (
            <ReferenceArea
              x1={refArea.left}
              x2={refArea.right}
              strokeOpacity={0.3}
              fill="var(--chart-1)"
              fillOpacity={0.3}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
      {domain && (
        <button
          onClick={handleReset}
          className="absolute top-2 right-2 text-xs bg-muted px-2 py-1 rounded hover:bg-muted/80"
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
    <div className="space-y-2">
      <h3 className="text-2xl font-bold text-muted-foreground">
        Total downloads per package for the period
      </h3>
      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr>
              <th className="text-left p-2 font-medium">Package</th>
              <th className="text-right p-2 font-medium">Total</th>
              <th className="text-right p-2 font-medium">Daily Avg</th>
            </tr>
          </thead>
          <tbody>
            {packages.map((pkg) => (
              <tr key={pkg.name} className="border-t">
                <td className="p-2 text-left">{pkg.name}</td>
                <td className="p-2 text-right">
                  {pkg.totalDownloads.toLocaleString()}
                </td>
                <td className="p-2 text-right text-muted-foreground">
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
    <div className="min-h-screen bg-background text-foreground p-4 md:p-8">
      <Card className="w-full max-w-7xl mx-auto">
        <CardHeader>
          <CardTitle className="text-2xl font-bold tracking-tight">
            npm Downloads
          </CardTitle>
          <CardDescription>
            Download statistics for npm packages and authors
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={mode === "author" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("author")}
            >
              Author
            </Button>
            <Button
              variant={mode === "package" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode("package")}
            >
              Package
            </Button>
            <div className="h-4 w-px bg-border mx-2"></div>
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
              className="flex-1 min-w-[180px] h-8 px-3 rounded-md border border-input bg-background text-sm"
            />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 px-2 rounded-md border border-input bg-background text-sm"
            />
            <span className="text-muted-foreground text-sm">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-8 px-2 rounded-md border border-input bg-background text-sm"
            />
            <Button
              onClick={handleSearch}
              disabled={isFetching || !searchValue.trim()}
              size="sm"
            >
              {isFetching ? "Loading..." : "Search"}
            </Button>
          </div>

          {isFetching && (
            <div className="space-y-3">
              <div className="h-6 bg-muted rounded w-32 animate-pulse"></div>
              <div className="h-[300px] bg-muted rounded-lg animate-pulse"></div>
            </div>
          )}

          {isError && (
            <div className="text-sm text-destructive">
              Error:{" "}
              {error instanceof Error ? error.message : "Failed to fetch data"}
            </div>
          )}

          {data && (
            <>
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-xl font-semibold">
                    {totalDownloads.toLocaleString()} total downloads
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {data.packages.length} package(s) • {startDate} → {endDate}
                  </div>
                </div>
              </div>

              <Tabs
                value={period}
                onValueChange={(v) => setPeriod(v as Period)}
              >
                <TabsList>
                  <TabsTrigger value="weekly">Weekly</TabsTrigger>
                  <TabsTrigger value="monthly">Monthly</TabsTrigger>
                  <TabsTrigger value="yearly">Yearly</TabsTrigger>
                </TabsList>
              </Tabs>

              <ChartContainer config={chartConfig} className="h-[300px]">
                <DownloadsChartWithZoom data={currentData} period={period} />
              </ChartContainer>

              {mode === "author" && data.packages.length > 0 && (
                <PackagesTable packages={data.packages} />
              )}
            </>
          )}

          {!data && !isLoading && !isError && !isFetching && (
            <div className="text-center text-muted-foreground py-8">
              Enter a username or package name to view downloads
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default NpmDownloadsApp;
