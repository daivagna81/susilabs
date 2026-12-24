"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, LogOut, Plus, RefreshCw, Trash2 } from "lucide-react";
import { MATERIALS, MaterialSwatch } from "@/config/materials";
import { PricingConfig } from "@/config/pricing";
import {
  QuoteRequestRecord,
  RequestStatus,
  SketchEnquiryRecord,
} from "@/lib/db";
import { formatDuration, formatINR } from "@/lib/pricingEngine";

type EnrichedEnquiry = SketchEnquiryRecord & { downloadUrl: string | null };
type EnrichedQuote = QuoteRequestRecord & { downloadUrl: string | null };

interface InboxResponse {
  admin: string;
  enquiries: EnrichedEnquiry[];
  quotes: EnrichedQuote[];
  pricing: PricingConfig;
  capability: {
    slicerReady: boolean;
    productionRatesConfirmed: boolean;
    missingComponents: string[];
  };
}

const STATUS_OPTIONS: RequestStatus[] = [
  "new",
  "reviewing",
  "quoted",
  "approved",
  "completed",
  "archived",
];

export function AdminInboxClient({
  initialAuthenticated,
}: {
  initialAuthenticated: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [username, setUsername] = useState("studio");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<"quotes" | "enquiries" | "pricing" | "colors">("quotes");
  const [data, setData] = useState<InboxResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);

  // Editable pricing draft state (in INR rupees for easy editing)
  const [pricingDraft, setPricingDraft] = useState<PricingConfig | null>(null);

  // Editable colour inventory state (controls which colours display on /print and /materials)
  const [colorsDraft, setColorsDraft] = useState<Record<string, MaterialSwatch[]> | null>(null);
  const [colorsMsg, setColorsMsg] = useState<string | null>(null);
  const [newColorByMat, setNewColorByMat] = useState<
    Record<string, { name: string; hex: string; finish: MaterialSwatch["finish"] }>
  >(() =>
    Object.fromEntries(
      MATERIALS.map((m) => [
        m.id,
        {
          name: "",
          hex: "#3B82F6",
          finish: m.id === "petg-functional" ? "satin" : "matte",
        },
      ])
    )
  );

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const [res, colorsRes] = await Promise.all([
        fetch("/api/admin/inbox", { cache: "no-store" }),
        fetch("/api/admin/colors", { cache: "no-store" }),
      ]);
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const json = (await res.json()) as InboxResponse;
      setData(json);
      setPricingDraft(json.pricing);
      if (colorsRes.ok) {
        const colorsJson = (await colorsRes.json()) as Record<string, MaterialSwatch[]>;
        setColorsDraft(colorsJson);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      loadInbox();
    }
  }, [authenticated, loadInbox]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const j = await res.json();
      setLoginError(j.error || "Sign in failed.");
      return;
    }
    setAuthenticated(true);
    setPassword("");
  };

  const handleLogout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuthenticated(false);
    setData(null);
  };

  const handleUpdateRecord = async (
    kind: "quote" | "enquiry",
    id: string,
    patch: {
      status?: RequestStatus;
      staffNotes?: string;
      adjustedPricePaise?: number | null;
    }
  ) => {
    await fetch("/api/admin/inbox", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id, ...patch }),
    });
    await loadInbox();
  };

  const handleDeleteFile = async (kind: "quote" | "enquiry", id: string) => {
    if (!confirm("Permanently delete this customer's private file from storage?")) {
      return;
    }
    await fetch("/api/admin/inbox", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id }),
    });
    await loadInbox();
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricingDraft) return;
    setSavingMsg(null);
    const res = await fetch("/api/admin/pricing", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pricingDraft),
    });
    if (res.ok) {
      setSavingMsg("Pricing configuration saved.");
      await loadInbox();
    } else {
      setSavingMsg("Failed to save pricing configuration.");
    }
  };

  const handleToggleColor = (matId: string, swatchId: string) => {
    setColorsDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [matId]: (prev[matId] ?? []).map((s) =>
          s.id === swatchId ? { ...s, availableInStudio: !s.availableInStudio } : s
        ),
      };
    });
  };

  const handleUpdateColorField = (
    matId: string,
    swatchId: string,
    patch: Partial<MaterialSwatch>
  ) => {
    setColorsDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [matId]: (prev[matId] ?? []).map((s) =>
          s.id === swatchId ? { ...s, ...patch } : s
        ),
      };
    });
  };

  const handleDeleteColor = (matId: string, swatchId: string) => {
    setColorsDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [matId]: (prev[matId] ?? []).filter((s) => s.id !== swatchId),
      };
    });
  };

  const handleAddColor = (matId: string) => {
    const entry = newColorByMat[matId];
    const name = entry?.name.trim();
    if (!name) return;
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || `color-${Date.now()}`;
    const newSwatch: MaterialSwatch = {
      id: `${slug}-${Date.now().toString(36).slice(-4)}`,
      name,
      hex: entry.hex.toUpperCase(),
      finish: entry.finish,
      availableInStudio: true,
    };
    setColorsDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [matId]: [...(prev[matId] ?? []), newSwatch],
      };
    });
    setNewColorByMat((prev) => ({
      ...prev,
      [matId]: { ...prev[matId], name: "" },
    }));
  };

  const handleSaveColors = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colorsDraft) return;
    setColorsMsg(null);
    const res = await fetch("/api/admin/colors", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(colorsDraft),
    });
    if (res.ok) {
      const saved = (await res.json()) as Record<string, MaterialSwatch[]>;
      setColorsDraft(saved);
      setColorsMsg("Colour display saved — Print Studio & Materials updated.");
    } else {
      setColorsMsg("Failed to save colour display.");
    }
  };

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md px-5 py-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FF641E]">
          Protected Studio Area
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[#F6F3EC]">
          Susi Labs Admin Inbox
        </h1>
        <p className="mt-2 text-xs text-[#A8A298]">
          Staff authentication is verified on the server. Customer uploads and
          enquiries are never exposed publicly.
        </p>

        <form
          onSubmit={handleLogin}
          className="mt-8 space-y-4 border border-[#262626] bg-[#141414] p-6"
        >
          {loginError && (
            <div className="border border-[#FF641E] bg-[#1B1410] p-3 text-xs text-[#F6F3EC]">
              {loginError}
            </div>
          )}
          <div>
            <label
              htmlFor="admin-user"
              className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
            >
              Username
            </label>
            <input
              id="admin-user"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 text-sm text-[#F6F3EC]"
            />
          </div>
          <div>
            <label
              htmlFor="admin-pass"
              className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
            >
              Password
            </label>
            <input
              id="admin-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 text-sm text-[#F6F3EC]"
            />
          </div>
          <button
            type="submit"
            className="h-11 w-full bg-[#FF641E] text-sm font-semibold text-[#101010] hover:bg-[#FF783B]"
          >
            Sign in
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242424] pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#FF641E]">
            Studio Operations
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#F6F3EC]">
            Admin Inbox
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadInbox}
            className="inline-flex h-9 items-center gap-1.5 border border-[#2E2E2E] px-3 text-xs text-[#F6F3EC] hover:border-[#FF641E]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 items-center gap-1.5 border border-[#2E2E2E] px-3 text-xs text-[#A8A298] hover:text-[#F6F3EC]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* Operator Diagnostics Banner */}
      {data && data.capability.missingComponents.length > 0 && (
        <div className="mt-6 border border-[#343434] bg-[#161412] p-4 text-xs">
          <p className="font-mono uppercase tracking-[0.14em] text-[#FF641E]">
            Pending Production Configuration
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[#A8A298]">
            {data.capability.missingComponents.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-6 flex gap-2 border-b border-[#242424]">
        <button
          type="button"
          onClick={() => setTab("quotes")}
          className={`px-4 py-2.5 text-xs font-medium ${
            tab === "quotes"
              ? "border-b-2 border-[#FF641E] text-[#F6F3EC]"
              : "text-[#A8A298] hover:text-[#F6F3EC]"
          }`}
        >
          Print Requests ({data?.quotes.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab("enquiries")}
          className={`px-4 py-2.5 text-xs font-medium ${
            tab === "enquiries"
              ? "border-b-2 border-[#FF641E] text-[#F6F3EC]"
              : "text-[#A8A298] hover:text-[#F6F3EC]"
          }`}
        >
          Idea Enquiries ({data?.enquiries.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab("pricing")}
          className={`px-4 py-2.5 text-xs font-medium ${
            tab === "pricing"
              ? "border-b-2 border-[#FF641E] text-[#F6F3EC]"
              : "text-[#A8A298] hover:text-[#F6F3EC]"
          }`}
        >
          Pricing &amp; Rates
        </button>
        <button
          type="button"
          onClick={() => setTab("colors")}
          className={`px-4 py-2.5 text-xs font-medium ${
            tab === "colors"
              ? "border-b-2 border-[#FF641E] text-[#F6F3EC]"
              : "text-[#A8A298] hover:text-[#F6F3EC]"
          }`}
        >
          Colours
        </button>
      </div>

      {/* Tab 1: Print Requests */}
      {tab === "quotes" && (
        <div className="mt-6 space-y-4">
          {!data || data.quotes.length === 0 ? (
            <p className="py-10 text-sm text-[#767169]">No print requests yet.</p>
          ) : (
            data.quotes.map((q) => (
              <div
                key={q.id}
                className="border border-[#262626] bg-[#141414] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className="text-[#FF641E]">{q.referenceCode}</span>
                      <span className="text-[#767169]">
                        {q.kind === "sliced_quote" ? "Sliced Quote" : "Manual Quote"}
                      </span>
                      <span className="text-[#767169]">
                        {new Date(q.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-2 text-base font-medium text-[#F6F3EC]">
                      {q.customerName} ·{" "}
                      <span className="font-mono text-sm text-[#A8A298]">
                        {q.customerContact}
                      </span>
                      {q.pinCode ? ` · PIN ${q.pinCode}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Status for ${q.referenceCode}`}
                      value={q.status}
                      onChange={(e) =>
                        handleUpdateRecord("quote", q.id, {
                          status: e.target.value as RequestStatus,
                        })
                      }
                      className="h-9 border border-[#303030] bg-[#101010] px-2.5 font-mono text-xs uppercase text-[#F6F3EC]"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    {q.downloadUrl && q.file && (
                      <a
                        href={q.downloadUrl}
                        className="inline-flex h-9 items-center gap-1.5 border border-[#303030] px-3 text-xs text-[#F6F3EC] hover:border-[#FF641E]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        STL
                      </a>
                    )}
                    {q.file && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFile("quote", q.id)}
                        className="inline-flex h-9 items-center gap-1 border border-[#303030] px-2.5 text-xs text-[#A8A298] hover:border-[#FF641E] hover:text-[#FF641E]"
                        title="Delete private file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid gap-4 border-t border-[#222222] pt-4 text-xs sm:grid-cols-3">
                  <div className="font-mono text-[#A8A298]">
                    <p className="text-[#767169]">SETTINGS</p>
                    <p className="mt-1 text-[#F6F3EC]">
                      {q.options.materialId} / {q.options.colorId}
                    </p>
                    <p>
                      Quality: {q.options.qualityId} · Infill {q.options.infillPercent}% ·
                      Supports: {q.options.supportMode}
                    </p>
                    <p>
                      Scale {Math.round((q.options.transform?.scale ?? 1) * 100)}% · Qty{" "}
                      {q.options.quantity}
                    </p>
                  </div>

                  <div className="font-mono text-[#A8A298]">
                    <p className="text-[#767169]">SLICE &amp; SNAPSHOT</p>
                    {q.metrics ? (
                      <>
                        <p className="mt-1 text-[#F6F3EC]">
                          {formatDuration(q.metrics.printSeconds)} ·{" "}
                          {q.metrics.totalFilamentGrams} g · {q.metrics.layerCount} layers
                        </p>
                        {q.quoteSnapshot && (
                          <p>
                            Estimate: {formatINR(q.quoteSnapshot.totalPaise)} (
                            {q.quoteSnapshot.pricingVersion})
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="mt-1">Not sliced yet (manual review)</p>
                    )}
                  </div>

                  <div>
                    <p className="font-mono text-[#767169]">NOTES &amp; ADJUSTMENT</p>
                    {q.notes && (
                      <p className="mt-1 text-[#F6F3EC]">Customer: {q.notes}</p>
                    )}
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        defaultValue={q.staffNotes}
                        placeholder="Internal staff note…"
                        onBlur={(e) => {
                          if (e.target.value !== q.staffNotes) {
                            handleUpdateRecord("quote", q.id, {
                              staffNotes: e.target.value,
                            });
                          }
                        }}
                        className="h-8 flex-1 border border-[#2C2C2C] bg-[#101010] px-2 text-xs text-[#F6F3EC]"
                      />
                      <input
                        type="number"
                        placeholder="Adj ₹"
                        defaultValue={
                          q.adjustedPricePaise != null
                            ? (q.adjustedPricePaise / 100).toFixed(2)
                            : ""
                        }
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          handleUpdateRecord("quote", q.id, {
                            adjustedPricePaise: v ? Math.round(Number(v) * 100) : null,
                          });
                        }}
                        className="h-8 w-24 border border-[#2C2C2C] bg-[#101010] px-2 font-mono text-xs text-[#F6F3EC]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Idea Enquiries */}
      {tab === "enquiries" && (
        <div className="mt-6 space-y-4">
          {!data || data.enquiries.length === 0 ? (
            <p className="py-10 text-sm text-[#767169]">No idea enquiries yet.</p>
          ) : (
            data.enquiries.map((e) => (
              <div
                key={e.id}
                className="border border-[#262626] bg-[#141414] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className="text-[#FF641E]">{e.referenceCode}</span>
                      <span className="uppercase text-[#767169]">
                        Reply via {e.replyMethod}
                      </span>
                      <span className="text-[#767169]">
                        {new Date(e.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-2 text-base font-medium text-[#F6F3EC]">
                      {e.name} ·{" "}
                      <span className="font-mono text-sm text-[#A8A298]">
                        {e.contactValue}
                      </span>
                    </p>
                    <p className="mt-2 max-w-2xl text-sm text-[#A8A298]">
                      {e.description}
                    </p>
                    <p className="mt-2 font-mono text-xs text-[#767169]">
                      Dims: {e.approximateDimensions || "—"} · Qty: {e.quantity} ·
                      Target: {e.deadline || "—"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Status for ${e.referenceCode}`}
                      value={e.status}
                      onChange={(ev) =>
                        handleUpdateRecord("enquiry", e.id, {
                          status: ev.target.value as RequestStatus,
                        })
                      }
                      className="h-9 border border-[#303030] bg-[#101010] px-2.5 font-mono text-xs uppercase text-[#F6F3EC]"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {e.downloadUrl && e.file && (
                      <a
                        href={e.downloadUrl}
                        className="inline-flex h-9 items-center gap-1.5 border border-[#303030] px-3 text-xs text-[#F6F3EC] hover:border-[#FF641E]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        File
                      </a>
                    )}
                    {e.file && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFile("enquiry", e.id)}
                        className="inline-flex h-9 items-center gap-1 border border-[#303030] px-2.5 text-xs text-[#A8A298] hover:border-[#FF641E] hover:text-[#FF641E]"
                        title="Delete private file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Editable INR Pricing & Rates */}
      {tab === "pricing" && pricingDraft && (
        <form
          onSubmit={handleSavePricing}
          className="mt-6 max-w-2xl space-y-5 border border-[#262626] bg-[#141414] p-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium text-[#F6F3EC]">
                INR Selling Rates
              </h2>
              <p className="font-mono text-[11px] text-[#767169]">
                Active version: {pricingDraft.version}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#F6F3EC]">
              <input
                type="checkbox"
                checked={pricingDraft.productionRatesConfirmed}
                onChange={(e) =>
                  setPricingDraft({
                    ...pricingDraft,
                    productionRatesConfirmed: e.target.checked,
                  })
                }
              />
              Publish as confirmed live rates
            </label>
          </div>

          <div className="border border-[#FF641E]/35 bg-[#191512] p-4">
            <label
              htmlFor="admin-hourly-rate"
              className="block font-mono text-xs uppercase tracking-[0.12em] text-[#FF641E]"
            >
              Hourly Print Rate (INR / hour)
            </label>
            <p className="mt-1 text-xs text-[#A8A298]">
              Billed pro-rata from real OrcaSlicer print time. Set material, finishing,
              and setup rates below to 0 if you want pure hour-based pricing.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <span className="font-mono text-sm text-[#A8A298]">₹</span>
              <input
                id="admin-hourly-rate"
                type="number"
                step="1"
                min={0}
                value={(pricingDraft.machineRatePerHourPaise / 100).toFixed(2)}
                onChange={(e) =>
                  setPricingDraft({
                    ...pricingDraft,
                    machineRatePerHourPaise: Math.round(Number(e.target.value) * 100),
                  })
                }
                className="h-10 w-40 border border-[#2E2E2E] bg-[#101010] px-3 font-mono text-sm text-[#F6F3EC]"
              />
              <span className="font-mono text-xs text-[#767169]">/ hour</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ["finishingPerPartPaise", "Finishing / part (INR)"],
                ["setupPerOrderPaise", "Setup / order (INR)"],
                ["minimumOrderPaise", "Minimum order (INR)"],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block font-mono text-[11px] text-[#A8A298]">
                  {label}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={(pricingDraft[field] / 100).toFixed(2)}
                  onChange={(e) =>
                    setPricingDraft({
                      ...pricingDraft,
                      [field]: Math.round(Number(e.target.value) * 100),
                    })
                  }
                  className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 font-mono text-xs text-[#F6F3EC]"
                />
              </div>
            ))}
          </div>

          <div className="border-t border-[#242424] pt-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#767169]">
              Material rates (INR / gram)
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {Object.entries(pricingDraft.materialRatesPerGramPaise).map(
                ([matId, paise]) => (
                  <div key={matId}>
                    <label className="block font-mono text-[11px] text-[#A8A298]">
                      {matId}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={(paise / 100).toFixed(2)}
                      onChange={(e) =>
                        setPricingDraft({
                          ...pricingDraft,
                          materialRatesPerGramPaise: {
                            ...pricingDraft.materialRatesPerGramPaise,
                            [matId]: Math.round(Number(e.target.value) * 100),
                          },
                        })
                      }
                      className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#101010] px-3 font-mono text-xs text-[#F6F3EC]"
                    />
                  </div>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-6 border-t border-[#242424] pt-4 text-xs text-[#F6F3EC]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pricingDraft.shippingIncluded}
                onChange={(e) =>
                  setPricingDraft({
                    ...pricingDraft,
                    shippingIncluded: e.target.checked,
                  })
                }
              />
              Shipping included
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={pricingDraft.taxIncluded}
                onChange={(e) =>
                  setPricingDraft({
                    ...pricingDraft,
                    taxIncluded: e.target.checked,
                  })
                }
              />
              GST included
            </label>
          </div>

          {savingMsg && (
            <p className="font-mono text-xs text-[#FF641E]">{savingMsg}</p>
          )}

          <button
            type="submit"
            className="h-11 bg-[#FF641E] px-6 text-sm font-semibold text-[#101010] hover:bg-[#FF783B]"
          >
            Save pricing rules
          </button>
        </form>
      )}

      {/* Tab 4: Colour Display Inventory (controls /print and /materials) */}
      {tab === "colors" && colorsDraft && (
        <form onSubmit={handleSaveColors} className="mt-6 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border border-[#262626] bg-[#141414] p-5">
            <div>
              <h2 className="text-lg font-medium text-[#F6F3EC]">
                Displayed Filament Colours
              </h2>
              <p className="mt-1 text-xs text-[#A8A298]">
                Only checked colours appear on Print Studio and the Materials page.
                Add new colours or toggle stock anytime, then click Save colours.
              </p>
            </div>
            <button
              type="submit"
              className="h-10 bg-[#FF641E] px-5 text-xs font-semibold text-[#101010] hover:bg-[#FF783B]"
            >
              Save colours
            </button>
          </div>

          {colorsMsg && (
            <p className="font-mono text-xs text-[#FF641E]">{colorsMsg}</p>
          )}

          {MATERIALS.map((mat) => {
            const list = colorsDraft[mat.id] ?? [];
            const enabledCount = list.filter((s) => s.availableInStudio).length;
            const draftNew = newColorByMat[mat.id] ?? {
              name: "",
              hex: "#3B82F6",
              finish: "matte" as const,
            };

            return (
              <div
                key={mat.id}
                className="border border-[#262626] bg-[#141414] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222222] pb-3">
                  <div>
                    <h3 className="text-base font-medium text-[#F6F3EC]">
                      {mat.name}{" "}
                      <span className="font-mono text-xs text-[#767169]">
                        ({mat.code})
                      </span>
                    </h3>
                    <p className="font-mono text-[11px] text-[#A8A298]">
                      {enabledCount} of {list.length} colours displayed on website
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((sw) => (
                    <div
                      key={sw.id}
                      className={`flex items-center gap-2.5 border p-2.5 ${
                        sw.availableInStudio
                          ? "border-[#383838] bg-[#19191B]"
                          : "border-[#222222] bg-[#111112] opacity-65"
                      }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Display ${sw.name} on website`}
                        checked={sw.availableInStudio}
                        onChange={() => handleToggleColor(mat.id, sw.id)}
                        className="h-4 w-4 shrink-0 accent-[#FF641E]"
                      />
                      <input
                        type="color"
                        aria-label={`Hex for ${sw.name}`}
                        value={sw.hex}
                        onChange={(e) =>
                          handleUpdateColorField(mat.id, sw.id, {
                            hex: e.target.value.toUpperCase(),
                          })
                        }
                        className="h-7 w-7 shrink-0 cursor-pointer border border-white/20 bg-transparent"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <input
                          type="text"
                          value={sw.name}
                          onChange={(e) =>
                            handleUpdateColorField(mat.id, sw.id, {
                              name: e.target.value,
                            })
                          }
                          className="h-7 w-full border border-[#2C2C2C] bg-[#101010] px-2 text-xs text-[#F6F3EC]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={sw.finish}
                            onChange={(e) =>
                              handleUpdateColorField(mat.id, sw.id, {
                                finish: e.target.value as MaterialSwatch["finish"],
                              })
                            }
                            className="h-6 border border-[#2C2C2C] bg-[#101010] px-1.5 font-mono text-[10px] text-[#A8A298]"
                          >
                            <option value="matte">matte</option>
                            <option value="satin">satin</option>
                            <option value="semi-gloss">semi-gloss</option>
                          </select>
                          <span className="font-mono text-[10px] text-[#767169]">
                            {sw.hex}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteColor(mat.id, sw.id)}
                        aria-label={`Remove ${sw.name}`}
                        title="Remove colour"
                        className="p-1.5 text-[#767169] hover:text-[#FF641E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add new colour row */}
                <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#222222] pt-4">
                  <input
                    type="color"
                    aria-label={`New colour hex for ${mat.name}`}
                    value={draftNew.hex}
                    onChange={(e) =>
                      setNewColorByMat((prev) => ({
                        ...prev,
                        [mat.id]: { ...draftNew, hex: e.target.value.toUpperCase() },
                      }))
                    }
                    className="h-9 w-10 cursor-pointer border border-[#303030] bg-transparent"
                  />
                  <input
                    type="text"
                    placeholder={`Add new ${mat.code} colour name…`}
                    value={draftNew.name}
                    onChange={(e) =>
                      setNewColorByMat((prev) => ({
                        ...prev,
                        [mat.id]: { ...draftNew, name: e.target.value },
                      }))
                    }
                    className="h-9 min-w-[200px] flex-1 border border-[#2E2E2E] bg-[#101010] px-3 text-xs text-[#F6F3EC]"
                  />
                  <select
                    value={draftNew.finish}
                    onChange={(e) =>
                      setNewColorByMat((prev) => ({
                        ...prev,
                        [mat.id]: {
                          ...draftNew,
                          finish: e.target.value as MaterialSwatch["finish"],
                        },
                      }))
                    }
                    className="h-9 border border-[#2E2E2E] bg-[#101010] px-2.5 font-mono text-xs text-[#F6F3EC]"
                  >
                    <option value="matte">matte</option>
                    <option value="satin">satin</option>
                    <option value="semi-gloss">semi-gloss</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddColor(mat.id)}
                    className="inline-flex h-9 items-center gap-1.5 border border-[#3A3A3A] px-3.5 text-xs font-medium text-[#F6F3EC] hover:border-[#FF641E] hover:text-[#FF641E]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add colour
                  </button>
                </div>
              </div>
            );
          })}
        </form>
      )}
    </div>
  );
}
