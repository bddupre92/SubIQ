"use client";

import { useEffect, useState } from "react";
import { api, PlatformStats } from "@/lib/api";

export default function HomePage() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api.getStats().then(setStats).catch(console.error);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      window.location.href = `/search?q=${encodeURIComponent(query.trim())}`;
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-navy-800 via-navy-800 to-teal-700 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
          <div className="inline-block bg-teal-500/20 text-teal-300 px-4 py-1.5 rounded-full text-sm font-medium mb-6">
            Free during beta — no credit card required
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-tight mb-6">
            The <span className="text-teal-400">FICO Score</span> for
            <br />
            Construction Subcontractors
          </h1>
          <p className="text-xl text-gray-300 max-w-2xl mx-auto mb-10">
            Search any subcontractor and instantly see their safety record,
            license status, financial risk, and performance score — all from
            public data.
          </p>

          {/* Search Bar */}
          <form onSubmit={handleSearch} className="max-w-2xl mx-auto">
            <div className="flex gap-3">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by contractor name (e.g., 'ABC Electric')"
                className="flex-1 px-5 py-4 rounded-xl text-gray-900 text-lg
                  placeholder-gray-400 focus:outline-none focus:ring-2
                  focus:ring-teal-400 shadow-lg"
              />
              <button
                type="submit"
                className="bg-accent-400 hover:bg-accent-500 text-white px-8 py-4
                  rounded-xl font-bold text-lg transition-colors shadow-lg"
              >
                Search
              </button>
            </div>
          </form>

          {/* Stats */}
          {stats && (
            <div className="flex flex-wrap justify-center gap-8 mt-14">
              <StatItem
                value={formatNumber(stats.total_contractors)}
                label="Contractors Indexed"
              />
              <StatItem
                value={formatNumber(stats.osha_inspections)}
                label="OSHA Inspections"
              />
              <StatItem
                value={String(stats.states_covered)}
                label="States Covered"
              />
              <StatItem
                value={formatNumber(stats.scored_contractors)}
                label="Scores Computed"
              />
            </div>
          )}
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center mb-4">
            How SubIQ Works
          </h2>
          <p className="text-gray-500 text-center max-w-xl mx-auto mb-14">
            We aggregate public data from multiple government and industry
            sources to build a composite performance score for every
            subcontractor.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <StepCard
              step={1}
              title="Aggregate Public Data"
              description="We pull OSHA inspections, state licenses, court records, permits, and reviews into a unified contractor profile."
              icon="📊"
            />
            <StepCard
              step={2}
              title="Compute SubIQ Score"
              description="Our scoring engine weighs safety, longevity, licensing, legal risk, and project volume into a single 0-100 score."
              icon="🧮"
            />
            <StepCard
              step={3}
              title="Make Informed Decisions"
              description="Search any sub before you bid. Compare performance across trades. Protect your project from hidden risks."
              icon="✅"
            />
          </div>
        </div>
      </section>

      {/* Score Breakdown */}
      <section className="bg-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-center mb-4">
            What&apos;s in a SubIQ Score?
          </h2>
          <p className="text-gray-500 text-center max-w-xl mx-auto mb-14">
            Six weighted signals combined into one actionable number.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <SignalCard
              title="Safety Record"
              weight="25%"
              description="OSHA inspection history, violation severity, penalty amounts, and recency-weighted incident trends."
              color="bg-red-50 text-red-700 border-red-200"
            />
            <SignalCard
              title="License Status"
              weight="15%"
              description="Active state licenses, classifications, disciplinary actions, and multi-state coverage."
              color="bg-blue-50 text-blue-700 border-blue-200"
            />
            <SignalCard
              title="Business Longevity"
              weight="15%"
              description="Years in operation based on earliest license or inspection record. Stability indicator."
              color="bg-green-50 text-green-700 border-green-200"
            />
            <SignalCard
              title="Reviews & Reputation"
              weight="15%"
              description="Google ratings, BBB accreditation, sentiment analysis of review text, complaint patterns."
              color="bg-yellow-50 text-yellow-700 border-yellow-200"
            />
            <SignalCard
              title="Legal & Financial"
              weight="15%"
              description="Mechanics liens, tax liens, court judgments — active vs. resolved, amounts, frequency."
              color="bg-purple-50 text-purple-700 border-purple-200"
            />
            <SignalCard
              title="Project Volume"
              weight="15%"
              description="Building permit activity, federal contract history, and project throughput indicators."
              color="bg-teal-50 text-teal-700 border-teal-200"
            />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold mb-4">
            Stop Guessing. Start Knowing.
          </h2>
          <p className="text-gray-500 mb-8">
            Join general contractors who use SubIQ to vet subcontractors before
            every bid. Free during our beta.
          </p>
          <a
            href="/search"
            className="btn-primary inline-block text-lg px-10 py-4"
          >
            Search Subcontractors Free
          </a>
        </div>
      </section>
    </div>
  );
}

/* ---- Sub-components ---- */

function StatItem({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <div className="text-3xl font-bold text-teal-400">{value}</div>
      <div className="text-sm text-gray-400 mt-1">{label}</div>
    </div>
  );
}

function StepCard({
  step,
  title,
  description,
  icon,
}: {
  step: number;
  title: string;
  description: string;
  icon: string;
}) {
  return (
    <div className="card text-center">
      <div className="text-4xl mb-4">{icon}</div>
      <div className="inline-block bg-teal-50 text-teal-600 text-xs font-bold px-2.5 py-1 rounded-full mb-3">
        Step {step}
      </div>
      <h3 className="text-lg font-bold mb-2">{title}</h3>
      <p className="text-gray-500 text-sm">{description}</p>
    </div>
  );
}

function SignalCard({
  title,
  weight,
  description,
  color,
}: {
  title: string;
  weight: string;
  description: string;
  color: string;
}) {
  return (
    <div className={`rounded-xl border p-5 ${color}`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-bold">{title}</h3>
        <span className="text-xs font-mono font-bold opacity-70">
          {weight}
        </span>
      </div>
      <p className="text-sm opacity-80">{description}</p>
    </div>
  );
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
