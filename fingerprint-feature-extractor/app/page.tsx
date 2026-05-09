"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Search,
  Activity,
  Fingerprint,
  Database,
  AlertCircle,
  UserPlus,
  Download,
  ArrowRight,
  CheckCircle2,
  XCircle,
  BarChart3,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NavHeader } from "@/components/fingerprint/nav-header";
import { Footer } from "@/components/fingerprint/footer";
import {
  generateCSVReport,
  downloadReport,
  generateTimestamp,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

interface HealthStatus {
  status: string;
  models_loaded?: {
    verification: boolean;
    identification: boolean;
    gallery: boolean;
  };
  gallery_size?: number;
  enrolled_count?: number;
  error?: string;
}

interface Metrics {
  verification?: {
    accuracy: number;
    eer: number;
    far_at_eer: number;
    frr_at_eer: number;
    cv_mean: number;
    total_pairs: number;
    genuine_pairs: number;
    impostor_pairs: number;
  };
  identification?: {
    rank1_accuracy: number;
    rank5_accuracy: number;
    cv_mean: number;
    n_subjects: number;
    total_samples: number;
    k_neighbors: number;
  };
}

// Pulsing status dot
function StatusDot({ active }: { active: boolean }) {
  return (
    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
      {active && (
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-60" />
      )}
      <span
        className={cn(
          "relative inline-flex rounded-full h-2.5 w-2.5",
          active ? "bg-green-500" : "bg-destructive"
        )}
      />
    </span>
  );
}

// Metric display row
function MetricItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xl font-bold font-mono text-foreground">{value}</span>
    </div>
  );
}

const ROLE_RANK: Record<string, number> = { first_responder: 0, nurse: 1, admin: 2 };

const featureCards = [
  {
    href: "/verify",
    icon: ShieldCheck,
    title: "1:1 Verification",
    description: "Compare two fingerprints",
    detail:
      "Upload two fingerprint images to determine if they belong to the same person.",
    colorClass: "text-primary",
    bgClass: "bg-primary/10 group-hover:bg-primary/20",
    borderHover: "hover:border-primary/40",
    metricsKey: "verification" as const,
    minRole: "nurse",
  },
  {
    href: "/identify",
    icon: Search,
    title: "1:N Identification",
    description: "Search the gallery",
    detail:
      "Upload a fingerprint to find who it belongs to across the enrolled database. KNN classifier with distance-weighted voting returns ranked top-5 candidates.",
    colorClass: "text-secondary",
    bgClass: "bg-secondary/10 group-hover:bg-secondary/20",
    borderHover: "hover:border-secondary/40",
    metricsKey: "identification" as const,
    minRole: "first_responder",
  },
  {
    href: "/enroll",
    icon: UserPlus,
    title: "Enroll Subject",
    description: "Add to gallery",
    detail:
      "Step-by-step wizard to register new subjects. Capture 2–4 fingerprint images per person for optimal template quality and matching accuracy.",
    colorClass: "text-primary",
    bgClass: "bg-primary/10 group-hover:bg-primary/20",
    borderHover: "hover:border-primary/40",
    metricsKey: null,
    minRole: "admin",
  },
];

export default function DashboardPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<string>("first_responder");

  useEffect(() => {
    const match = document.cookie.match(/(?:^|; )biohealth_role=([^;]*)/);
    if (match) setRole(decodeURIComponent(match[1]));
  }, []);

  const visibleCards = featureCards.filter(
    card => (ROLE_RANK[role] ?? 0) >= (ROLE_RANK[card.minRole] ?? 0)
  );
  const canVerify = (ROLE_RANK[role] ?? 0) >= ROLE_RANK["nurse"];

  useEffect(() => {
    async function fetchStatus() {
      try {
        const healthRes = await fetch("/api/health");
        if (healthRes.ok) {
          const healthData: HealthStatus = await healthRes.json();
          setHealth(healthData);
          if (healthData.status === "ok") {
            try {
              const metricsRes = await fetch("/api/metrics");
              if (metricsRes.ok) setMetrics(await metricsRes.json());
            } catch {
              // metrics optional
            }
          }
        } else {
          setHealth({ status: "offline", error: "Server not running" });
        }
      } catch {
        setHealth({ status: "offline", error: "Could not connect" });
      } finally {
        setLoading(false);
      }
    }
    fetchStatus();
  }, []);

  const isOnline = health?.status === "ok";

  const handleExportReport = () => {
    if (!metrics) return;
    const reportData = {
      title: "Fingerprint Biometric System — Performance Report",
      generatedAt: generateTimestamp(),
      metrics: {
        accuracy: metrics.verification?.accuracy ?? 0,
        eer: metrics.verification?.eer ?? 0,
        far: metrics.verification?.far_at_eer ?? 0,
        frr: metrics.verification?.frr_at_eer ?? 0,
        cvMean: metrics.verification?.cv_mean ?? 0,
      },
      details: {
        "Verification Pairs": metrics.verification?.total_pairs ?? 0,
        "Identification Subjects": metrics.identification?.n_subjects ?? 0,
        "Identification Samples": metrics.identification?.total_samples ?? 0,
        "Rank-1 Accuracy": `${((metrics.identification?.rank1_accuracy ?? 0) * 100).toFixed(1)}%`,
        "Rank-5 Accuracy": `${((metrics.identification?.rank5_accuracy ?? 0) * 100).toFixed(1)}%`,
        Gallery: `${health?.gallery_size ?? 0} subjects`,
        Enrolled: `${health?.enrolled_count ?? 0} subjects`,
      },
    };
    downloadReport(`fingerprint-report-${Date.now()}.csv`, generateCSVReport(reportData));
  };

  return (
    <div className="min-h-screen flex flex-col">
      <NavHeader />

      {/* ── Hero ── */}
      <section
        className="relative overflow-hidden border-b border-border/50"
        aria-label="System overview"
      >
        {/* Dot grid backdrop */}
        <div className="absolute inset-0 bg-grid opacity-25" aria-hidden="true" />
        {/* Radial glow behind heading */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 h-72 w-72 rounded-full bg-primary/10 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-6xl w-full px-6 py-16 md:py-20">
          <div className="flex flex-col items-center text-center gap-5 max-w-2xl mx-auto">
            {/* Pill badge */}
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 border border-primary/20 px-4 py-1.5 text-sm font-medium text-primary">
              <Fingerprint className="h-4 w-4" aria-hidden="true" />
              Biometric Authentication System
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-balance leading-tight">
              Secure Fingerprint{" "}
              <span className="gradient-text">Verification</span>
            </h1>

            <p className="text-muted-foreground text-lg text-pretty max-w-xl leading-relaxed">
              Enterprise-grade fingerprint authentication powered by SVM &amp;
              KNN machine learning, trained on FVC benchmark databases.
            </p>

            <div className="flex items-center gap-3 flex-wrap justify-center mt-1">
              {canVerify && (
                <Button asChild size="lg" className="glow-primary">
                  <Link href="/verify">
                    <ShieldCheck className="h-4 w-4 mr-2" aria-hidden="true" />
                    Verify Fingerprints
                  </Link>
                </Button>
              )}
              <Button asChild size="lg" variant={canVerify ? "outline" : "default"} className={!canVerify ? "glow-primary" : ""}>
                <Link href="/identify">
                  <Search className="h-4 w-4 mr-2" aria-hidden="true" />
                  Identify Person
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Main content ── */}
      <main
        id="main-content"
        className="flex-1 mx-auto max-w-6xl w-full px-6 py-10"
      >
        <div className="flex flex-col gap-10">
          {/* System Status */}
          <section aria-label="System status">
            <Card className="border-border/60">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <Activity className="h-5 w-5 text-primary" aria-hidden="true" />
                    <CardTitle className="text-base">System Status</CardTitle>
                  </div>
                  <Badge
                    variant={isOnline ? "default" : "destructive"}
                    className={cn(
                      "font-mono text-xs px-3 py-1",
                      isOnline && "bg-green-500/15 text-green-400 border border-green-500/30"
                    )}
                  >
                    {loading ? "Checking…" : isOnline ? "● Online" : "● Offline"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span className="animate-spin h-4 w-4 border-2 border-primary/30 border-t-primary rounded-full inline-block" aria-hidden="true" />
                    Connecting to inference server…
                  </div>
                ) : isOnline ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      {
                        active: health?.models_loaded?.verification ?? false,
                        label: "Verification Model",
                      },
                      {
                        active: health?.models_loaded?.identification ?? false,
                        label: "Identification Model",
                      },
                      {
                        active: health?.models_loaded?.gallery ?? false,
                        label: `Gallery (${health?.gallery_size ?? 0} subjects)`,
                      },
                    ].map(({ active, label }) => (
                      <div key={label} className="flex items-center gap-2.5 text-sm">
                        <StatusDot active={active} />
                        <span className={active ? "text-foreground" : "text-muted-foreground"}>
                          {label}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                      <Database className="h-4 w-4" aria-hidden="true" />
                      <span>{health?.enrolled_count ?? 0} enrolled</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3 rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                    <AlertCircle
                      className="h-5 w-5 text-destructive mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-semibold text-foreground">
                        Python server is not running
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Start it with:{" "}
                        <code className="font-mono bg-muted px-2 py-0.5 rounded text-foreground">
                          python scripts/server.py
                        </code>
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Feature cards */}
          <section aria-label="Main features">
            <h2 className="text-xl font-bold text-foreground mb-4">Features</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {visibleCards.map((card) => (
                <Link
                  key={card.href}
                  href={card.href}
                  className="group focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded-xl"
                >
                  <Card
                    className={cn(
                      "h-full border-border/60 transition-all duration-200 hover:shadow-lg hover:shadow-primary/5",
                      card.borderHover
                    )}
                  >
                    <CardHeader>
                      <div className="flex items-start gap-3">
                        <div
                          className={cn(
                            "rounded-xl p-2.5 transition-colors duration-200 shrink-0",
                            card.bgClass
                          )}
                        >
                          <card.icon
                            className={cn("h-6 w-6", card.colorClass)}
                            aria-hidden="true"
                          />
                        </div>
                        <div>
                          <CardTitle className="text-base">{card.title}</CardTitle>
                          <CardDescription className="text-xs mt-0.5">
                            {card.description}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {card.detail}
                      </p>

                      {/* Inline metrics */}
                      {card.metricsKey === "verification" && metrics?.verification && (
                        <div className="flex gap-4 text-xs font-mono text-muted-foreground border-t border-border/60 pt-3">
                          <span>
                            EER: {(metrics.verification.eer * 100).toFixed(2)}%
                          </span>
                          <span>
                            Acc: {(metrics.verification.accuracy * 100).toFixed(1)}%
                          </span>
                        </div>
                      )}
                      {card.metricsKey === "identification" && metrics?.identification && (
                        <div className="flex gap-4 text-xs font-mono text-muted-foreground border-t border-border/60 pt-3">
                          <span>
                            Rank-1:{" "}
                            {(metrics.identification.rank1_accuracy * 100).toFixed(1)}%
                          </span>
                          <span>
                            Subjects: {metrics.identification.n_subjects}
                          </span>
                        </div>
                      )}
                      {card.metricsKey === null && health && (
                        <div className="flex gap-4 text-xs font-mono text-muted-foreground border-t border-border/60 pt-3">
                          <span>Gallery: {health.gallery_size ?? 0}</span>
                          <span>Enrolled: {health.enrolled_count ?? 0}</span>
                        </div>
                      )}

                      <div
                        className={cn(
                          "flex items-center gap-1.5 text-sm font-medium transition-colors duration-150",
                          card.colorClass
                        )}
                      >
                        Open
                        <ArrowRight
                          className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform"
                          aria-hidden="true"
                        />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>

          {/* Performance Metrics */}
          {metrics && (
            <section aria-label="Performance metrics">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <BarChart3
                    className="h-5 w-5 text-primary"
                    aria-hidden="true"
                  />
                  <h2 className="text-xl font-bold text-foreground">
                    Performance Metrics
                  </h2>
                </div>
                <Button
                  onClick={handleExportReport}
                  variant="outline"
                  size="sm"
                  className="border-border/60"
                >
                  <Download className="h-4 w-4 mr-2" aria-hidden="true" />
                  Export Report
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {metrics.verification && (
                  <Card className="border-border/60">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide">
                        <Fingerprint
                          className="h-4 w-4 text-primary"
                          aria-hidden="true"
                        />
                        Verification (SVM)
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 gap-5">
                        <MetricItem
                          label="Accuracy"
                          value={`${(metrics.verification.accuracy * 100).toFixed(1)}%`}
                        />
                        <MetricItem
                          label="Equal Error Rate"
                          value={`${(metrics.verification.eer * 100).toFixed(2)}%`}
                        />
                        <MetricItem
                          label="FAR @ EER"
                          value={`${(metrics.verification.far_at_eer * 100).toFixed(2)}%`}
                        />
                        <MetricItem
                          label="FRR @ EER"
                          value={`${(metrics.verification.frr_at_eer * 100).toFixed(2)}%`}
                        />
                        <MetricItem
                          label="CV Score"
                          value={`${(metrics.verification.cv_mean * 100).toFixed(1)}%`}
                        />
                        <MetricItem
                          label="Total Pairs"
                          value={metrics.verification.total_pairs.toLocaleString()}
                        />
                      </div>
                    </CardContent>
                  </Card>
                )}

                {metrics.identification && (
                  <Card className="border-border/60">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide">
                        <Search
                          className="h-4 w-4 text-secondary"
                          aria-hidden="true"
                        />
                        Identification (KNN)
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 gap-5">
                        <MetricItem
                          label="Rank-1 Accuracy"
                          value={`${(metrics.identification.rank1_accuracy * 100).toFixed(1)}%`}
                        />
                        <MetricItem
                          label="Rank-5 Accuracy"
                          value={`${(metrics.identification.rank5_accuracy * 100).toFixed(1)}%`}
                        />
                        <MetricItem
                          label="CV Score"
                          value={`${(metrics.identification.cv_mean * 100).toFixed(1)}%`}
                        />
                        <MetricItem
                          label="Subjects"
                          value={metrics.identification.n_subjects.toString()}
                        />
                        <MetricItem
                          label="Total Samples"
                          value={metrics.identification.total_samples.toLocaleString()}
                        />
                        <MetricItem
                          label="K Neighbors"
                          value={metrics.identification.k_neighbors.toString()}
                        />
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
