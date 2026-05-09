"use client";

import { useState, useEffect, useCallback } from "react";
import {
  ScrollText, ArrowLeft, RefreshCw, ChevronLeft, ChevronRight,
  ShieldCheck, Search, UserPlus, Lock, AlertCircle, Loader2,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavHeader } from "@/components/fingerprint/nav-header";
import { Footer } from "@/components/fingerprint/footer";
import { cn } from "@/lib/utils";

interface AuditEntry {
  id:                      string;
  timestamp:               string;
  action:                  string;
  result:                  string;
  confidence:              number | null;
  subject_id:              string | null;
  subject_name_hash:       string | null;
  minutiae_count:          number | null;
  details:                 string | null;
  performed_by:            string | null;
  performed_by_username:   string | null;
}

interface HistoryResponse {
  entries: AuditEntry[];
  total:   number;
  limit:   number;
  offset:  number;
  error?:  string;
}

const ACTION_META: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  verify:   { label: "Verify",   icon: ShieldCheck, color: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  identify: { label: "Identify", icon: Search,      color: "bg-purple-500/15 text-purple-400 border-purple-500/30" },
  enroll:   { label: "Enroll",   icon: UserPlus,    color: "bg-green-500/15 text-green-400 border-green-500/30" },
  encrypt:  { label: "Encrypt",  icon: Lock,        color: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" },
  decrypt:  { label: "Decrypt",  icon: Lock,        color: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" },
};

const RESULT_COLOR: Record<string, string> = {
  match:    "text-green-400",
  found:    "text-green-400",
  enrolled: "text-green-400",
  no_match: "text-muted-foreground",
  error:    "text-destructive",
};

const PAGE_SIZE = 50;

function ActionBadge({ action }: { action: string }) {
  const meta = ACTION_META[action];
  if (!meta) return <Badge variant="outline" className="font-mono text-xs">{action}</Badge>;
  const Icon = meta.icon;
  return (
    <Badge variant="outline" className={cn("gap-1 text-xs font-medium", meta.color)}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

function ResultBadge({ result }: { result: string }) {
  const color = RESULT_COLOR[result] ?? "text-muted-foreground";
  return <span className={cn("text-xs font-semibold uppercase tracking-wide", color)}>{result}</span>;
}

export default function HistoryPage() {
  const [entries, setEntries]   = useState<AuditEntry[]>([]);
  const [total, setTotal]       = useState(0);
  const [page, setPage]         = useState(0);
  const [action, setAction]     = useState<string>("all");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<string | null>(null);

  const fetchPage = useCallback(async (pageIdx: number, actionFilter: string) => {
    setLoading(true);
    setError(null);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      const params = new URLSearchParams({
        limit:  String(PAGE_SIZE),
        offset: String(pageIdx * PAGE_SIZE),
      });
      if (actionFilter !== "all") params.set("action", actionFilter);

      const res = await fetch(`/api/history?${params}`, { signal: controller.signal });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setError(errData.error || `Server error (${res.status})`);
        return;
      }

      const data: HistoryResponse = await res.json();
      if (data.error) { setError(data.error); return; }
      setEntries(data.entries);
      setTotal(data.total);
      setLastFetched(new Date().toLocaleTimeString());
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Request timed out. Please try again.");
      } else {
        setError("Failed to connect to server.");
      }
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPage(page, action); }, [page, action, fetchPage]);

  function handleActionChange(a: string) {
    setAction(a);
    setPage(0);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="min-h-screen flex flex-col">
      <NavHeader />

      <main id="main-content" className="flex-1 mx-auto max-w-6xl w-full px-6 py-10">
        <div className="flex flex-col gap-6">

          {/* Page header */}
          <div className="flex flex-col gap-3">
            <Link href="/"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-orange-500/15 p-3 ring-1 ring-orange-500/20">
                  <ScrollText className="h-7 w-7 text-orange-500" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">Audit Log</h1>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    All fingerprint operations — pseudonymised, tamper-evident
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {lastFetched && (
                  <span className="text-xs text-muted-foreground">Updated {lastFetched}</span>
                )}
                <Button variant="outline" size="sm" onClick={() => fetchPage(page, action)} disabled={loading}
                  className="gap-1.5">
                  <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                  Refresh
                </Button>
              </div>
            </div>
          </div>

          {/* Stats bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(["all", "verify", "identify", "enroll"] as const).map((a) => (
              <button key={a}
                onClick={() => handleActionChange(a)}
                className={cn(
                  "rounded-xl border px-4 py-3 text-left transition-all",
                  action === a
                    ? "border-primary/40 bg-primary/10 ring-1 ring-primary/20"
                    : "border-border/60 bg-muted/20 hover:bg-muted/40"
                )}>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-0.5">
                  {a === "all" ? "All Actions" : a.charAt(0).toUpperCase() + a.slice(1)}
                </p>
                <p className={cn("text-xl font-bold font-mono", action === a ? "text-primary" : "text-foreground")}>
                  {a === "all" ? total : "—"}
                </p>
              </button>
            ))}
          </div>

          {/* Error */}
          {error && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
              <AlertCircle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          {/* Table */}
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {action === "all" ? "All Events" : `${action.charAt(0).toUpperCase() + action.slice(1)} Events`}
              </CardTitle>
              <CardDescription>
                {total} total · showing {Math.min(PAGE_SIZE, entries.length)} on page {page + 1} of {totalPages}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : entries.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
                  <ScrollText className="h-8 w-8 opacity-30" />
                  <p className="text-sm">No events recorded yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border/60 bg-muted/30">
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Time</th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Action</th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Result</th>
                        <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">Confidence</th>
                        <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">Minutiae</th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Subject Hash</th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Performed By</th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry, i) => (
                        <tr key={entry.id}
                          className={cn(
                            "border-b border-border/40 transition-colors hover:bg-muted/20",
                            i % 2 === 0 ? "bg-background" : "bg-muted/10"
                          )}>
                          {/* Timestamp */}
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="text-xs text-foreground font-mono">
                              {new Date(entry.timestamp).toLocaleDateString()}
                            </p>
                            <p className="text-xs text-muted-foreground font-mono">
                              {new Date(entry.timestamp).toLocaleTimeString()}
                            </p>
                          </td>
                          {/* Action */}
                          <td className="px-4 py-3">
                            <ActionBadge action={entry.action} />
                          </td>
                          {/* Result */}
                          <td className="px-4 py-3">
                            <ResultBadge result={entry.result} />
                          </td>
                          {/* Confidence */}
                          <td className="px-4 py-3 text-right">
                            {entry.confidence != null ? (
                              <span className={cn(
                                "font-mono text-xs font-semibold",
                                entry.confidence >= 70 ? "text-green-400"
                                  : entry.confidence >= 40 ? "text-yellow-400"
                                  : "text-muted-foreground"
                              )}>
                                {entry.confidence.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
                            )}
                          </td>
                          {/* Minutiae */}
                          <td className="px-4 py-3 text-right">
                            <span className="font-mono text-xs text-muted-foreground">
                              {entry.minutiae_count ?? "—"}
                            </span>
                          </td>
                          {/* Subject hash */}
                          <td className="px-4 py-3">
                            {entry.subject_id ? (
                              <span className="font-mono text-xs text-muted-foreground truncate block max-w-[120px]" title={entry.subject_id}>
                                {entry.subject_id.slice(0, 12)}…
                              </span>
                            ) : entry.subject_name_hash ? (
                              <span className="font-mono text-xs text-muted-foreground" title="SHA-256 name hash">
                                ~{entry.subject_name_hash}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">—</span>
                            )}
                          </td>
                          {/* Performed by */}
                          <td className="px-4 py-3">
                            {entry.performed_by_username ? (
                              <span className="text-xs font-medium text-foreground">
                                {entry.performed_by_username}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                          {/* Details */}
                          <td className="px-4 py-3 max-w-[260px]">
                            <p className="text-xs text-muted-foreground truncate" title={entry.details ?? ""}>
                              {entry.details ?? "—"}
                            </p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-border/40">
                  <Button variant="outline" size="sm" disabled={page === 0 || loading}
                    onClick={() => setPage(p => p - 1)} className="gap-1.5">
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {page + 1} of {totalPages}
                  </span>
                  <Button variant="outline" size="sm" disabled={page >= totalPages - 1 || loading}
                    onClick={() => setPage(p => p + 1)} className="gap-1.5">
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Privacy note */}
          <p className="text-xs text-muted-foreground text-center">
            Subject identifiers are pseudonymised — SHA-256 hashes only. No plaintext patient names or IDs are stored in the audit trail.
          </p>

        </div>
      </main>

      <Footer />
    </div>
  );
}
