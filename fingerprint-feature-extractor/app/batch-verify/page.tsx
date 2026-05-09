"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  ArrowLeft,
  Upload,
  Trash2,
  Download,
  AlertCircle,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavHeader } from "@/components/fingerprint/nav-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface BatchVerificationPair {
  id: string;
  image1: File | null;
  image2: File | null;
  result?: {
    match: boolean;
    score: number;
    confidence: number;
  };
  loading?: boolean;
  error?: string;
}

interface BatchResults {
  totalPairs: number;
  matches: number;
  nonMatches: number;
  errors: number;
  averageConfidence: number;
}

export default function BatchVerifyPage() {
  const [pairs, setPairs] = useState<BatchVerificationPair[]>([]);
  const [results, setResults] = useState<BatchResults | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const addPair = () => {
    setPairs([
      ...pairs,
      {
        id: `pair-${Date.now()}-${Math.random()}`,
        image1: null,
        image2: null,
      },
    ]);
  };

  const removePair = (index: number) => {
    setPairs(pairs.filter((_, i) => i !== index));
  };

  const updatePairImage = (index: number, imageField: "image1" | "image2", file: File) => {
    const newPairs = [...pairs];
    newPairs[index][imageField] = file;
    setPairs(newPairs);
  };

  const handleImageClick = (index: number, field: "image1" | "image2") => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        updatePairImage(index, field, file);
      }
    };
    input.click();
  };

  const handleVerifyAll = async () => {
    if (pairs.length === 0) return;

    setVerifying(true);
    const updatedPairs = pairs.map((p) => ({ ...p, loading: true }));
    setPairs(updatedPairs);

    try {
      const verificationResults = await Promise.all(
        pairs.map(async (pair, index) => {
          if (!pair.image1 || !pair.image2) {
            return {
              ...pair,
              loading: false,
              error: "Missing one or both images",
            };
          }

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 30_000);
          try {
            const formData = new FormData();
            formData.append("image1", pair.image1);
            formData.append("image2", pair.image2);

            const response = await fetch("/api/verify", {
              method: "POST",
              body: formData,
              signal: controller.signal,
            });

            if (!response.ok) {
              const errData = await response.json().catch(() => ({}));
              return {
                ...pair,
                loading: false,
                error: errData.error || `Server error (${response.status})`,
              };
            }

            const data = await response.json();

            return {
              ...pair,
              loading: false,
              result: {
                match: data.match,
                score: data.score,
                confidence: data.confidence,
              },
            };
          } catch (err) {
            const isTimeout = err instanceof DOMException && err.name === "AbortError";
            return {
              ...pair,
              loading: false,
              error: isTimeout ? "Request timed out" : "Verification failed",
            };
          } finally {
            clearTimeout(timeout);
          }
        })
      );

      setPairs(verificationResults);

      // Calculate summary
      const completedResults = verificationResults.filter((p) => p.result);
      const matches = completedResults.filter((p) => p.result?.match).length;
      const confidences = completedResults.map((p) => p.result?.confidence || 0);
      const avgConfidence =
        confidences.length > 0
          ? confidences.reduce((a, b) => a + b, 0) / confidences.length
          : 0;

      setResults({
        totalPairs: pairs.length,
        matches,
        nonMatches: completedResults.length - matches,
        errors: verificationResults.filter((p) => p.error).length,
        averageConfidence: avgConfidence,
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleExportResults = () => {
    if (!results || exporting) return;
    setExporting(true);

    const csvContent = [
      "Batch Verification Results",
      `Date: ${new Date().toISOString()}`,
      "",
      "Summary",
      `Total Pairs,${results.totalPairs}`,
      `Matches,${results.matches}`,
      `Non-Matches,${results.nonMatches}`,
      `Errors,${results.errors}`,
      `Average Confidence,${results.averageConfidence.toFixed(2)}%`,
      "",
      "Detailed Results",
      "Pair #,Image 1,Image 2,Match,Score,Confidence,Error",
      ...pairs.map((p, idx) => [
        idx + 1,
        p.image1?.name || "N/A",
        p.image2?.name || "N/A",
        p.result ? (p.result.match ? "Yes" : "No") : "N/A",
        p.result ? p.result.score.toFixed(4) : "N/A",
        p.result ? p.result.confidence.toFixed(1) + "%" : "N/A",
        p.error || "None",
      ]),
    ]
      .map((row) => (Array.isArray(row) ? row.join(",") : row))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `batch-verification-${Date.now()}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    setExporting(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <NavHeader />

      <main className="flex-1 mx-auto max-w-6xl w-full px-6 py-8">
        <div className="flex flex-col gap-8">
          {/* Header */}
          <div className="flex flex-col gap-2">
            <Link
              href="/"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Dashboard
            </Link>
            <div className="flex items-center gap-3 mt-2">
              <div className="rounded-lg bg-primary/10 p-2.5">
                <CheckCircle2 className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  Batch Verification
                </h1>
                <p className="text-sm text-muted-foreground">
                  Verify multiple fingerprint pairs at once
                </p>
              </div>
            </div>
          </div>

          {/* Summary */}
          {results && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Batch Results</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Total Pairs</p>
                    <p className="text-2xl font-bold mt-1">{results.totalPairs}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Matches</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-400 mt-1">
                      {results.matches}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">No Match</p>
                    <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400 mt-1">
                      {results.nonMatches}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Errors</p>
                    <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                      {results.errors}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">Avg Confidence</p>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                      {results.averageConfidence.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <Button
                  onClick={handleExportResults}
                  className="w-full mt-4"
                  variant="outline"
                  disabled={exporting}
                >
                  {exporting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Exporting…
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 mr-2" />
                      Export as CSV
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Verification table */}
          {pairs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Fingerprint Pairs</CardTitle>
                <CardDescription>
                  Upload image pairs for batch verification
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Image 1</TableHead>
                        <TableHead>Image 2</TableHead>
                        <TableHead className="text-center">Result</TableHead>
                        <TableHead className="text-center">Confidence</TableHead>
                        <TableHead className="w-24">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pairs.map((pair, idx) => (
                        <TableRow key={pair.id}>
                          <TableCell className="font-medium">{idx + 1}</TableCell>
                          <TableCell>
                            <button
                              onClick={() => handleImageClick(idx, "image1")}
                              className="text-sm w-full text-left px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                            >
                              {pair.image1 ? (
                                <span className="text-foreground truncate">
                                  {pair.image1.name}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  Click to upload image 1
                                </span>
                              )}
                            </button>
                          </TableCell>
                          <TableCell>
                            <button
                              onClick={() => handleImageClick(idx, "image2")}
                              className="text-sm w-full text-left px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                            >
                              {pair.image2 ? (
                                <span className="text-foreground truncate">
                                  {pair.image2.name}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  Click to upload image 2
                                </span>
                              )}
                            </button>
                          </TableCell>
                          <TableCell className="text-center">
                            {pair.loading ? (
                              <Loader2 className="h-4 w-4 animate-spin mx-auto text-muted-foreground" />
                            ) : pair.error ? (
                              <Badge variant="destructive" className="text-xs">
                                Error
                              </Badge>
                            ) : pair.result ? (
                              <Badge
                                variant={pair.result.match ? "default" : "secondary"}
                                className="text-xs"
                              >
                                {pair.result.match ? "Match" : "No Match"}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                Pending
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-center text-sm">
                            {pair.result ? (
                              <span className="font-mono">
                                {pair.result.confidence.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removePair(idx)}
                              disabled={verifying}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Add pair button and verify button */}
          <div className="flex gap-3 justify-center flex-wrap">
            <Button
              variant="outline"
              onClick={addPair}
              disabled={verifying}
            >
              <Upload className="h-4 w-4 mr-2" />
              Add Pair
            </Button>
            {pairs.length > 0 && (
              <Button
                onClick={handleVerifyAll}
                disabled={verifying || pairs.some((p) => !p.image1 || !p.image2)}
                className="min-w-[150px]"
              >
                {verifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Verify All
                  </>
                )}
              </Button>
            )}
          </div>

          {pairs.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
                <AlertCircle className="h-12 w-12 text-muted-foreground" />
                <div className="text-center">
                  <h3 className="font-semibold text-foreground">
                    No pairs added yet
                  </h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Click "Add Pair" to start adding fingerprint pairs for
                    batch verification
                  </p>
                </div>
                <Button onClick={addPair}>
                  <Upload className="h-4 w-4 mr-2" />
                  Add First Pair
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
