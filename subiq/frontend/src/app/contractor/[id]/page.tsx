"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api, ContractorDetail } from "@/lib/api";
import ScoreRing from "@/components/ScoreRing";

interface Inspection {
  activity_nr: number;
  estab_name: string;
  site_city: string;
  site_state: string;
  open_date: string;
  total_violations: number;
  serious_violations: number;
  willful_violations: number;
  total_penalty: number;
  case_type: string;
}

interface License {
  state: string;
  license_number: string;
  license_type: string;
  classification: string;
  status: string;
  issue_date: string;
  expiration_date: string;
}

export default function ContractorPage() {
  const params = useParams();
  const id = params.id as string;

  const [contractor, setContractor] = useState<ContractorDetail | null>(null);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [licenses, setLicenses] = useState<License[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "inspections" | "licenses">("overview");

  useEffect(() => {
    if (!id) return;
    Promise.all([
      api.getContractor(id),
      api.getInspections(id),
      api.getLicenses(id),
    ])
      .then(([c, insp, lic]) => {
        setContractor(c);
        setInspections(insp.inspections || []);
        setLicenses(lic.licenses || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="inline-block w-10 h-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-gray-400 mt-4">Loading contractor profile...</p>
      </div>
    );
  }

  if (!contractor) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h2 className="text-2xl font-bold text-gray-700">
          Contractor not found
        </h2>
        <a href="/search" className="text-teal-600 hover:underline mt-4 inline-block">
          Back to search
        </a>
      </div>
    );
  }

  const breakdown = contractor.score_breakdown || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Back link */}
      <a
        href="/search"
        className="text-sm text-gray-400 hover:text-teal-600 transition-colors mb-6 inline-block"
      >
        ← Back to search
      </a>

      {/* Header */}
      <div className="card flex flex-col md:flex-row items-start md:items-center gap-6 mb-8">
        <ScoreRing
          score={contractor.subiq_score ?? null}
          confidence={contractor.subiq_confidence}
          size={140}
        />
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">
            {contractor.name}
          </h1>
          {contractor.dba_names && contractor.dba_names.length > 0 && (
            <p className="text-sm text-gray-400 mt-1">
              DBA: {contractor.dba_names.join(", ")}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 mt-3">
            {contractor.primary_trade && (
              <span className="bg-teal-50 text-teal-700 text-sm font-medium px-3 py-1 rounded-full">
                {contractor.primary_trade}
              </span>
            )}
            {contractor.is_verified && (
              <span className="bg-green-50 text-green-700 text-sm font-medium px-3 py-1 rounded-full">
                ✓ Verified
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-6 mt-4 text-sm text-gray-500">
            {contractor.address_city && (
              <span>
                📍 {contractor.address_street ? `${contractor.address_street}, ` : ""}
                {contractor.address_city}, {contractor.address_state}{" "}
                {contractor.address_zip}
              </span>
            )}
            {contractor.phone && <span>📞 {contractor.phone}</span>}
            {contractor.website && (
              <a
                href={contractor.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-600 hover:underline"
              >
                🌐 Website
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Score Breakdown */}
      {Object.keys(breakdown).length > 0 && (
        <div className="card mb-8">
          <h2 className="text-lg font-bold mb-4">Score Breakdown</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {Object.entries(breakdown).map(([key, val]: [string, any]) => (
              <ScoreBreakdownCard
                key={key}
                label={key}
                score={val?.score ?? val}
                weight={val?.weight}
                quality={val?.data_quality}
              />
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <div className="flex gap-6">
          {(["overview", "inspections", "licenses"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors capitalize ${
                activeTab === tab
                  ? "border-teal-500 text-teal-600"
                  : "border-transparent text-gray-400 hover:text-gray-600"
              }`}
            >
              {tab}
              {tab === "inspections" && inspections.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded-full">
                  {inspections.length}
                </span>
              )}
              {tab === "licenses" && licenses.length > 0 && (
                <span className="ml-1.5 bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded-full">
                  {licenses.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <OverviewTab
          contractor={contractor}
          inspections={inspections}
          licenses={licenses}
        />
      )}
      {activeTab === "inspections" && (
        <InspectionsTab inspections={inspections} />
      )}
      {activeTab === "licenses" && <LicensesTab licenses={licenses} />}

      {/* Data sources */}
      {contractor.data_sources && contractor.data_sources.length > 0 && (
        <div className="mt-8 text-xs text-gray-400 text-center">
          Data sources: {contractor.data_sources.join(" · ")}
          {contractor.score_updated_at && (
            <span>
              {" "}
              · Score updated{" "}
              {new Date(contractor.score_updated_at).toLocaleDateString()}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ---- Sub-components ---- */

function ScoreBreakdownCard({
  label,
  score,
  weight,
  quality,
}: {
  label: string;
  score: number;
  weight?: number;
  quality?: string;
}) {
  const color = getScoreColor(score);
  return (
    <div className="text-center p-3 rounded-lg bg-gray-50">
      <div className="text-2xl font-bold" style={{ color }}>
        {score}
      </div>
      <div className="text-xs font-medium text-gray-700 capitalize mt-1">
        {label}
      </div>
      {weight && (
        <div className="text-xs text-gray-400 mt-0.5">
          {(weight * 100).toFixed(0)}% weight
        </div>
      )}
      {quality && (
        <div
          className={`text-xs mt-1 px-1.5 py-0.5 rounded inline-block ${
            quality === "high"
              ? "bg-green-50 text-green-600"
              : quality === "medium"
              ? "bg-yellow-50 text-yellow-600"
              : "bg-gray-100 text-gray-500"
          }`}
        >
          {quality} data
        </div>
      )}
    </div>
  );
}

function OverviewTab({
  contractor,
  inspections,
  licenses,
}: {
  contractor: ContractorDetail;
  inspections: Inspection[];
  licenses: License[];
}) {
  const totalPenalties = inspections.reduce(
    (sum, i) => sum + (i.total_penalty || 0),
    0
  );
  const totalViolations = inspections.reduce(
    (sum, i) => sum + (i.total_violations || 0),
    0
  );
  const seriousViolations = inspections.reduce(
    (sum, i) => sum + (i.serious_violations || 0),
    0
  );
  const activeLicenses = licenses.filter(
    (l) => l.status?.toLowerCase() === "active"
  ).length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Quick Stats */}
      <div className="card">
        <h3 className="font-bold text-sm text-gray-500 uppercase tracking-wider mb-4">
          Safety Summary
        </h3>
        <div className="space-y-3">
          <QuickStat label="Total Inspections" value={String(inspections.length)} />
          <QuickStat label="Total Violations" value={String(totalViolations)} />
          <QuickStat
            label="Serious Violations"
            value={String(seriousViolations)}
            alert={seriousViolations > 0}
          />
          <QuickStat
            label="Total Penalties"
            value={`$${totalPenalties.toLocaleString()}`}
            alert={totalPenalties > 10000}
          />
        </div>
      </div>

      <div className="card">
        <h3 className="font-bold text-sm text-gray-500 uppercase tracking-wider mb-4">
          Licensing Summary
        </h3>
        <div className="space-y-3">
          <QuickStat label="Total Licenses" value={String(licenses.length)} />
          <QuickStat label="Active Licenses" value={String(activeLicenses)} />
          <QuickStat
            label="States Licensed"
            value={String(new Set(licenses.map((l) => l.state)).size)}
          />
        </div>
      </div>

      {/* Recent inspections preview */}
      {inspections.length > 0 && (
        <div className="card md:col-span-2">
          <h3 className="font-bold text-sm text-gray-500 uppercase tracking-wider mb-4">
            Recent Inspections
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-400 border-b">
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Location</th>
                  <th className="pb-2 pr-4">Type</th>
                  <th className="pb-2 pr-4">Violations</th>
                  <th className="pb-2">Penalty</th>
                </tr>
              </thead>
              <tbody>
                {inspections.slice(0, 5).map((insp) => (
                  <tr key={insp.activity_nr} className="border-b border-gray-50">
                    <td className="py-2 pr-4">{insp.open_date || "N/A"}</td>
                    <td className="py-2 pr-4">
                      {insp.site_city}, {insp.site_state}
                    </td>
                    <td className="py-2 pr-4">{insp.case_type || "—"}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={
                          insp.serious_violations > 0
                            ? "text-red-600 font-medium"
                            : ""
                        }
                      >
                        {insp.total_violations}
                        {insp.serious_violations > 0 &&
                          ` (${insp.serious_violations} serious)`}
                      </span>
                    </td>
                    <td className="py-2">
                      ${(insp.total_penalty || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function InspectionsTab({ inspections }: { inspections: Inspection[] }) {
  if (inspections.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No OSHA inspections on record.
      </div>
    );
  }

  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-400 border-b">
            <th className="pb-2 pr-4">Activity #</th>
            <th className="pb-2 pr-4">Date</th>
            <th className="pb-2 pr-4">Establishment</th>
            <th className="pb-2 pr-4">Location</th>
            <th className="pb-2 pr-4">Type</th>
            <th className="pb-2 pr-4">Violations</th>
            <th className="pb-2 pr-4">Serious</th>
            <th className="pb-2 pr-4">Willful</th>
            <th className="pb-2">Penalty</th>
          </tr>
        </thead>
        <tbody>
          {inspections.map((insp) => (
            <tr
              key={insp.activity_nr}
              className="border-b border-gray-50 hover:bg-gray-50"
            >
              <td className="py-2 pr-4 font-mono text-xs">
                {insp.activity_nr}
              </td>
              <td className="py-2 pr-4">{insp.open_date || "N/A"}</td>
              <td className="py-2 pr-4">{insp.estab_name}</td>
              <td className="py-2 pr-4">
                {insp.site_city}, {insp.site_state}
              </td>
              <td className="py-2 pr-4">{insp.case_type || "—"}</td>
              <td className="py-2 pr-4">{insp.total_violations}</td>
              <td className="py-2 pr-4">
                <span
                  className={
                    insp.serious_violations > 0 ? "text-red-600 font-medium" : ""
                  }
                >
                  {insp.serious_violations}
                </span>
              </td>
              <td className="py-2 pr-4">
                <span
                  className={
                    insp.willful_violations > 0
                      ? "text-red-700 font-bold"
                      : ""
                  }
                >
                  {insp.willful_violations}
                </span>
              </td>
              <td className="py-2">
                ${(insp.total_penalty || 0).toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LicensesTab({ licenses }: { licenses: License[] }) {
  if (licenses.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        No license records found.
      </div>
    );
  }

  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-gray-400 border-b">
            <th className="pb-2 pr-4">State</th>
            <th className="pb-2 pr-4">License #</th>
            <th className="pb-2 pr-4">Type</th>
            <th className="pb-2 pr-4">Classification</th>
            <th className="pb-2 pr-4">Status</th>
            <th className="pb-2 pr-4">Issued</th>
            <th className="pb-2">Expires</th>
          </tr>
        </thead>
        <tbody>
          {licenses.map((lic, i) => (
            <tr key={i} className="border-b border-gray-50 hover:bg-gray-50">
              <td className="py-2 pr-4 font-medium">{lic.state}</td>
              <td className="py-2 pr-4 font-mono text-xs">
                {lic.license_number}
              </td>
              <td className="py-2 pr-4">{lic.license_type || "—"}</td>
              <td className="py-2 pr-4">{lic.classification || "—"}</td>
              <td className="py-2 pr-4">
                <span
                  className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                    lic.status?.toLowerCase() === "active"
                      ? "bg-green-50 text-green-700"
                      : lic.status?.toLowerCase() === "expired"
                      ? "bg-yellow-50 text-yellow-700"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  {lic.status || "Unknown"}
                </span>
              </td>
              <td className="py-2 pr-4">{lic.issue_date || "—"}</td>
              <td className="py-2">{lic.expiration_date || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QuickStat({
  label,
  value,
  alert = false,
}: {
  label: string;
  value: string;
  alert?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-500">{label}</span>
      <span
        className={`font-bold ${alert ? "text-red-600" : "text-gray-900"}`}
      >
        {value}
      </span>
    </div>
  );
}

function getScoreColor(score: number): string {
  if (score >= 80) return "#059669";
  if (score >= 60) return "#0D7377";
  if (score >= 40) return "#D97706";
  return "#DC2626";
}
