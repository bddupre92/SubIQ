"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { api, ContractorSummary } from "@/lib/api";
import ScoreRing from "@/components/ScoreRing";

const TRADES = [
  "Electrical",
  "Plumbing",
  "HVAC",
  "Roofing",
  "Concrete",
  "Drywall",
  "Painting",
  "Excavation",
  "Fire Protection",
  "Steel",
];

const STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA",
  "HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
  "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
  "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
];

export default function SearchPage() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "";

  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState<ContractorSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  // Filters
  const [stateFilter, setStateFilter] = useState("");
  const [tradeFilter, setTradeFilter] = useState("");
  const [minScore, setMinScore] = useState<number | "">("");

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await api.search(
        q.trim(),
        stateFilter || undefined,
        tradeFilter || undefined,
        minScore !== "" ? Number(minScore) : undefined
      );
      setResults(res.results);
      setTotal(res.total);
    } catch (err) {
      console.error("Search failed:", err);
      setResults([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [stateFilter, tradeFilter, minScore]);

  // Run initial search from URL params
  useEffect(() => {
    if (initialQ) doSearch(initialQ);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doSearch(query);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Search Header */}
      <form onSubmit={handleSubmit} className="mb-8">
        <div className="flex gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subcontractors by name..."
            className="input-search flex-1"
            autoFocus
          />
          <button type="submit" className="btn-primary whitespace-nowrap">
            Search
          </button>
        </div>
      </form>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Filters Sidebar */}
        <aside className="lg:w-64 shrink-0">
          <div className="card space-y-5">
            <h3 className="font-bold text-sm text-gray-500 uppercase tracking-wider">
              Filters
            </h3>

            {/* State */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                State
              </label>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
              >
                <option value="">All States</option>
                {STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Trade */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Trade
              </label>
              <select
                value={tradeFilter}
                onChange={(e) => setTradeFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
              >
                <option value="">All Trades</option>
                {TRADES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Min Score */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Minimum Score
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={minScore}
                onChange={(e) =>
                  setMinScore(e.target.value ? Number(e.target.value) : "")
                }
                placeholder="0"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
              />
            </div>

            <button
              type="button"
              onClick={() => doSearch(query)}
              className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Apply Filters
            </button>
          </div>
        </aside>

        {/* Results */}
        <div className="flex-1">
          {loading && (
            <div className="text-center py-20">
              <div className="inline-block w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-gray-400 mt-3">Searching contractors...</p>
            </div>
          )}

          {!loading && searched && results.length === 0 && (
            <div className="text-center py-20">
              <div className="text-5xl mb-4">🔍</div>
              <h3 className="text-lg font-bold text-gray-700 mb-2">
                No contractors found
              </h3>
              <p className="text-gray-400">
                Try a different search term or adjust your filters.
              </p>
            </div>
          )}

          {!loading && results.length > 0 && (
            <>
              <p className="text-sm text-gray-500 mb-4">
                {total} contractor{total !== 1 ? "s" : ""} found
              </p>
              <div className="space-y-4">
                {results.map((contractor) => (
                  <ContractorCard
                    key={contractor.id}
                    contractor={contractor}
                  />
                ))}
              </div>
            </>
          )}

          {!loading && !searched && (
            <div className="text-center py-20">
              <div className="text-5xl mb-4">🏗️</div>
              <h3 className="text-lg font-bold text-gray-700 mb-2">
                Search for a subcontractor
              </h3>
              <p className="text-gray-400">
                Enter a contractor name above to see their SubIQ score and
                performance data.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ContractorCard({ contractor }: { contractor: ContractorSummary }) {
  return (
    <a
      href={`/contractor/${contractor.id}`}
      className="card flex items-center gap-6 cursor-pointer hover:border-teal-200"
    >
      <ScoreRing
        score={contractor.subiq_score ?? null}
        confidence={contractor.subiq_confidence}
        size={80}
        showLabel={false}
      />
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-lg text-gray-900 truncate">
          {contractor.name}
        </h3>
        <div className="flex flex-wrap items-center gap-3 mt-1">
          {contractor.primary_trade && (
            <span className="inline-block bg-teal-50 text-teal-700 text-xs font-medium px-2.5 py-0.5 rounded-full">
              {contractor.primary_trade}
            </span>
          )}
          {contractor.address_city && contractor.address_state && (
            <span className="text-sm text-gray-400">
              {contractor.address_city}, {contractor.address_state}
            </span>
          )}
        </div>
      </div>
      <div className="text-right shrink-0">
        {contractor.subiq_score !== null && contractor.subiq_score !== undefined ? (
          <div>
            <div className="text-2xl font-bold" style={{ color: getScoreColor(contractor.subiq_score) }}>
              {contractor.subiq_score}
            </div>
            <div className="text-xs text-gray-400">SubIQ</div>
          </div>
        ) : (
          <div className="text-sm text-gray-400">Not scored</div>
        )}
      </div>
    </a>
  );
}

function getScoreColor(score: number): string {
  if (score >= 80) return "#059669";
  if (score >= 60) return "#0D7377";
  if (score >= 40) return "#D97706";
  return "#DC2626";
}
