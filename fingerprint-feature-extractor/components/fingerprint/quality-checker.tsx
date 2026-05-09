"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  Loader2,
  Eye,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QualityResult {
  quality_score: number;
  passes_threshold: boolean;
  contrast: number;
  entropy: number;
  ridge_density: number;
  reason: string;
}

interface QualityCheckerProps {
  onFileSelect?: (file: File, quality: QualityResult) => void;
  showPreview?: boolean;
  minQuality?: number;
}

export function QualityChecker({
  onFileSelect,
  showPreview = true,
  minQuality = 30,
}: QualityCheckerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [quality, setQuality] = useState<QualityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setError(null);
    setLoading(true);

    // Create preview
    if (showPreview) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setPreview(event.target?.result as string);
      };
      reader.readAsDataURL(selectedFile);
    }

    // Assess quality
    try {
      const formData = new FormData();
      formData.append("image", selectedFile);

      const response = await fetch(
        `/api/quality/assess?threshold=${minQuality}`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Quality assessment failed");
      }

      const result: QualityResult = await response.json();
      setQuality(result);

      if (onFileSelect && result.passes_threshold) {
        onFileSelect(selectedFile, result);
        // Reset form after successful selection
        setTimeout(() => {
          setFile(null);
          setPreview(null);
          setQuality(null);
          // Reset input
          const input = document.getElementById("quality-input") as HTMLInputElement;
          if (input) input.value = "";
        }, 1500);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to assess image quality"
      );
      setQuality(null);
    } finally {
      setLoading(false);
    }
  };

  const getQualityColor = (
    score: number
  ): { bg: string; text: string; icon: string } => {
    if (score >= 70)
      return { bg: "bg-green-500/10", text: "text-green-700", icon: "text-green-600" };
    if (score >= 40)
      return { bg: "bg-yellow-500/10", text: "text-yellow-700", icon: "text-yellow-600" };
    return { bg: "bg-red-500/10", text: "text-red-700", icon: "text-red-600" };
  };

  const qualityColor = quality ? getQualityColor(quality.quality_score) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Image Quality Assessment</CardTitle>
        <CardDescription>
          Check fingerprint image quality before processing
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* File Input */}
        <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors">
          <label htmlFor="quality-input" className="cursor-pointer block">
            <input
              id="quality-input"
              type="file"
              accept=".tif,.tiff,.bmp,.png,.jpg,.jpeg"
              onChange={handleFileSelect}
              className="hidden"
              disabled={loading}
            />
            <div className="space-y-2">
              <Eye className="h-8 w-8 mx-auto text-muted-foreground" />
              <div>
                <p className="font-medium text-foreground">
                  {loading ? "Analyzing..." : "Upload fingerprint image"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Drag & drop or click to select
                </p>
              </div>
            </div>
          </label>
        </div>

        {/* Preview */}
        {showPreview && preview && (
          <div className="rounded-lg overflow-hidden bg-muted">
            <img
              src={preview}
              alt="Preview"
              className="w-full h-auto max-h-48 object-cover"
            />
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Assessing image quality...
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-4 flex gap-3">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-destructive text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Quality Results */}
        {quality && !loading && (
          <div className={cn("rounded-lg p-4", qualityColor?.bg)}>
            <div className="space-y-4">
              {/* Status Badge */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {quality.passes_threshold ? (
                    <CheckCircle2 className={cn("h-5 w-5", qualityColor?.icon)} />
                  ) : (
                    <XCircle className={cn("h-5 w-5", qualityColor?.icon)} />
                  )}
                  <span className={cn("font-semibold", qualityColor?.text)}>
                    {quality.passes_threshold ? "Good Quality" : "Poor Quality"}
                  </span>
                </div>
                <Badge variant={quality.passes_threshold ? "default" : "destructive"}>
                  {quality.quality_score.toFixed(1)}/100
                </Badge>
              </div>

              {/* Reason */}
              <p className="text-sm text-muted-foreground">{quality.reason}</p>

              {/* Metrics Grid */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded bg-background/50 p-2 text-center">
                  <p className="text-xs text-muted-foreground">Contrast</p>
                  <p className="text-sm font-mono font-semibold text-foreground mt-0.5">
                    {quality.contrast.toFixed(1)}
                  </p>
                  <div className="w-full h-1 bg-muted rounded mt-1 overflow-hidden">
                    <div
                      className="h-full bg-primary"
                      style={{
                        width: `${Math.min(100, (quality.contrast / 50) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded bg-background/50 p-2 text-center">
                  <p className="text-xs text-muted-foreground">Entropy</p>
                  <p className="text-sm font-mono font-semibold text-foreground mt-0.5">
                    {quality.entropy.toFixed(2)}
                  </p>
                  <div className="w-full h-1 bg-muted rounded mt-1 overflow-hidden">
                    <div
                      className="h-full bg-blue-500"
                      style={{ width: `${quality.entropy * 100}%` }}
                    />
                  </div>
                </div>

                <div className="rounded bg-background/50 p-2 text-center">
                  <p className="text-xs text-muted-foreground">Ridge Clarity</p>
                  <p className="text-sm font-mono font-semibold text-foreground mt-0.5">
                    {(quality.ridge_density * 100).toFixed(1)}%
                  </p>
                  <div className="w-full h-1 bg-muted rounded mt-1 overflow-hidden">
                    <div
                      className="h-full bg-green-500"
                      style={{ width: `${quality.ridge_density * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              {quality.passes_threshold && (
                <div className="flex gap-2 pt-2">
                  <Button size="sm" className="flex-1">
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Use This Image
                  </Button>
                </div>
              )}

              {!quality.passes_threshold && (
                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setFile(null);
                      setPreview(null);
                      setQuality(null);
                    }}
                  >
                    Try Another Image
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Recommendations */}
        {!quality && !loading && (
          <div className="rounded-lg bg-muted/50 p-4 space-y-2 text-sm text-muted-foreground">
            <p className="font-medium">For best results:</p>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>Ensure good lighting and clear ridge patterns</li>
              <li>Fingerprint should fill most of the image</li>
              <li>Minimize smudges and noise</li>
              <li>High contrast between ridges and valleys</li>
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
