import Papa from "papaparse";
import { useMemo, useState } from "react";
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
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Import raw CSVs
import weeklyCsv from "../../weekly_downloads.csv?raw";
import monthlyCsv from "../../monthly_downloads.csv?raw";
import yearlyCsv from "../../yearly_downloads.csv?raw";

const chartConfig = {
  downloads: {
    label: "Downloads",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

type DataPoint = {
  date: string;
  downloads: number;
};

function parseCsv(csv: string, dateKey: string): DataPoint[] {
  const parsed = Papa.parse<any>(csv, { header: true, skipEmptyLines: true });
  return parsed.data.map((row) => ({
    date: row[dateKey],
    downloads: parseInt(row.Downloads || "0", 10),
  }));
}

export function DownloadsChart() {
  const weeklyData = useMemo(() => parseCsv(weeklyCsv, "Week"), []);
  const monthlyData = useMemo(() => parseCsv(monthlyCsv, "Month"), []);
  const yearlyData = useMemo(() => parseCsv(yearlyCsv, "Year"), []);

  const [activeTab, setActiveTab] = useState("monthly");

  const currentData =
    activeTab === "weekly"
      ? weeklyData
      : activeTab === "monthly"
        ? monthlyData
        : yearlyData;

  return (
    <Card className="w-full max-w-7xl mx-auto">
      <CardHeader>
        <CardTitle>NPM Downloads of tunnckoCore</CardTitle>
        <CardDescription>
          Over 10+ years, and 10.5 billion total downloads
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs
          defaultValue="monthly"
          onValueChange={setActiveTab}
          className="mb-4"
        >
          <TabsList>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
            <TabsTrigger value="yearly">Yearly</TabsTrigger>
          </TabsList>
        </Tabs>

        <ChartContainer config={chartConfig} className="h-[400px] w-full">
          <AreaChart
            accessibilityLayer
            data={currentData}
            margin={{
              left: 12,
              right: 12,
            }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickFormatter={(value) => `${(value / 1000000).toFixed(1)}M`}
              width={60}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  indicator="line"
                  formatter={(value: any) =>
                    new Intl.NumberFormat("en-US").format(value)
                  }
                />
              }
            />
            <Area
              dataKey="downloads"
              type="monotone"
              fill="var(--color-downloads)"
              fillOpacity={0.4}
              stroke="var(--color-downloads)"
              dot={{
                fill: "var(--color-downloads)",
                r: 4,
              }}
              activeDot={{
                r: 6,
              }}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
