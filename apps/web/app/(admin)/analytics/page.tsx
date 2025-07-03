'use client';

import { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface MetricsData {
  analytics: {
    pageViews: number;
    uniqueVisitors: number;
    avgSessionDuration: number;
    bounceRate: number;
    topPages: Array<{ page: string; views: number }>;
    deviceBreakdown: { desktop: number; mobile: number; tablet: number };
    realtimeUsers: number;
  };
  performance: {
    avgLatency: number;
    p95Latency: number;
    totalRequests: number;
    errorRate: number;
    modelCosts: Array<{ model: string; cost: number; requests: number }>;
  };
  revenue: {
    mrr: number;
    totalRevenue: number;
    activeSubscriptions: number;
    churnRate: number;
    arpu: number;
  };
  usage: {
    totalDeployments: number;
    activeUsers: number;
    storageUsed: number;
    bandwidthUsed: number;
  };
}

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

export default function AnalyticsPage() {
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState('7daysAgo');

  useEffect(() => {
    fetchMetrics();
  }, [dateRange]);

  const fetchMetrics = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/metrics?startDate=${dateRange}&endDate=today`);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch metrics');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg">Loading analytics...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-red-500">Error: {error}</div>
      </div>
    );
  }

  if (!metrics) {
    return null;
  }

  const deviceData = [
    { name: 'Desktop', value: metrics.analytics.deviceBreakdown.desktop },
    { name: 'Mobile', value: metrics.analytics.deviceBreakdown.mobile },
    { name: 'Tablet', value: metrics.analytics.deviceBreakdown.tablet },
  ];

  const performanceData = metrics.performance.modelCosts.map(item => ({
    name: item.model.replace('openai/', '').replace('anthropic/', ''),
    cost: item.cost,
    requests: item.requests,
  }));

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">Analytics Dashboard</h1>
        <select
          value={dateRange}
          onChange={(e) => setDateRange(e.target.value)}
          className="px-4 py-2 border rounded-md"
        >
          <option value="1daysAgo">Last 24 hours</option>
          <option value="7daysAgo">Last 7 days</option>
          <option value="30daysAgo">Last 30 days</option>
          <option value="90daysAgo">Last 90 days</option>
        </select>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Page Views"
          value={metrics.analytics.pageViews.toLocaleString()}
          subtitle={`${metrics.analytics.realtimeUsers} users online now`}
        />
        <MetricCard
          title="Unique Visitors"
          value={metrics.analytics.uniqueVisitors.toLocaleString()}
          subtitle={`${metrics.analytics.bounceRate}% bounce rate`}
        />
        <MetricCard
          title="MRR"
          value={`$${metrics.revenue.mrr.toLocaleString()}`}
          subtitle={`${metrics.revenue.activeSubscriptions} active subs`}
        />
        <MetricCard
          title="Avg Latency"
          value={`${metrics.performance.avgLatency}ms`}
          subtitle={`P95: ${metrics.performance.p95Latency}ms`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Pages */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Top Pages</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={metrics.analytics.topPages.slice(0, 5)}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="page" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="views" fill="#3B82F6" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Device Breakdown */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Device Breakdown</h2>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={deviceData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {deviceData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Model Costs */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">AI Model Costs</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={performanceData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis yAxisId="left" orientation="left" stroke="#3B82F6" />
              <YAxis yAxisId="right" orientation="right" stroke="#10B981" />
              <Tooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="cost" fill="#3B82F6" name="Cost ($)" />
              <Bar yAxisId="right" dataKey="requests" fill="#10B981" name="Requests" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Revenue Metrics */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Revenue Metrics</h2>
          <div className="space-y-4">
            <div className="flex justify-between">
              <span>Monthly Recurring Revenue</span>
              <span className="font-semibold">${metrics.revenue.mrr.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Total Revenue (30d)</span>
              <span className="font-semibold">${metrics.revenue.totalRevenue.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>ARPU</span>
              <span className="font-semibold">${metrics.revenue.arpu.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Churn Rate</span>
              <span className="font-semibold">{metrics.revenue.churnRate}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Usage Stats */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-semibold mb-4">Usage Statistics</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center">
            <div className="text-2xl font-bold">{metrics.usage.totalDeployments}</div>
            <div className="text-gray-600">Total Deployments</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{metrics.usage.activeUsers}</div>
            <div className="text-gray-600">Active Users (30d)</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{metrics.usage.storageUsed} GB</div>
            <div className="text-gray-600">Storage Used</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold">{metrics.usage.bandwidthUsed} GB</div>
            <div className="text-gray-600">Bandwidth Used</div>
          </div>
        </div>
      </div>

      {/* Vercel Analytics Integration */}
      <Analytics />
    </div>
  );
}

function MetricCard({ title, value, subtitle }: { title: string; value: string; subtitle: string }) {
  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <h3 className="text-sm font-medium text-gray-600">{title}</h3>
      <p className="text-2xl font-bold mt-2">{value}</p>
      <p className="text-sm text-gray-500 mt-1">{subtitle}</p>
    </div>
  );
}