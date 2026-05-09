"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Fingerprint } from "lucide-react";
import { cn } from "@/lib/utils";

interface VerifyResultProps {
  match: boolean;
  score: number;
  confidence: number;
  image1Minutiae: number;
  image2Minutiae: number;
}

function getConfidenceTier(confidence: number) {
  if (confidence >= 70)
    return { label: "High", barColor: "bg-green-500", textColor: "text-green-400" };
  if (confidence >= 30)
    return { label: "Medium", barColor: "bg-yellow-500", textColor: "text-yellow-400" };
  return { label: "Low", barColor: "bg-destructive", textColor: "text-destructive" };
}

export function VerifyResultCard({
  match,
  score,
  confidence,
  image1Minutiae,
  image2Minutiae,
}: VerifyResultProps) {
  const tier = getConfidenceTier(confidence);

  return (
    <Card
      className={cn(
        "border-2 transition-all duration-300",
        match
          ? "border-green-500/50 glow-success"
          : "border-destructive/50 glow-destructive"
      )}
      role="region"
      aria-label={`Verification result: ${match ? "Match confirmed" : "No match"}`}
    >
      <CardContent className="p-8">
        <div className="flex flex-col items-center gap-6">
          {/* Icon + verdict */}
          <div
            className={cn(
              "rounded-full p-5 ring-4",
              match
                ? "bg-green-500/10 text-green-400 ring-green-500/20"
                : "bg-destructive/10 text-destructive ring-destructive/20"
            )}
          >
            {match ? (
              <CheckCircle2 className="h-12 w-12" aria-hidden="true" />
            ) : (
              <XCircle className="h-12 w-12" aria-hidden="true" />
            )}
          </div>

          <div className="text-center">
            <h3
              className={cn(
                "text-3xl font-bold",
                match ? "text-green-400" : "text-destructive"
              )}
            >
              {match ? "Match Confirmed" : "No Match"}
            </h3>
            <p className="text-sm text-muted-foreground mt-1.5">
              {match
                ? "The fingerprints belong to the same person"
                : "The fingerprints do not match"}
            </p>
          </div>

          {/* Confidence bar */}
          <div className="w-full max-w-sm">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground font-medium">Confidence</span>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs font-semibold", tier.textColor)}>
                  {tier.label}
                </span>
                <span className="font-mono font-bold text-foreground">
                  {confidence.toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden">
              <div
                className={cn("h-full rounded-full transition-all duration-700", tier.barColor)}
                style={{ width: `${confidence}%` }}
                role="progressbar"
                aria-valuenow={Math.round(confidence)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Confidence level: ${confidence.toFixed(1)}%`}
              />
            </div>
          </div>

          {/* Minutiae stats */}
          <div className="flex flex-wrap gap-4 justify-center text-sm text-muted-foreground">
            <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2">
              <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                Image 1:{" "}
                <strong className="text-foreground font-mono">
                  {image1Minutiae}
                </strong>{" "}
                minutiae
              </span>
            </div>
            <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2">
              <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>
                Image 2:{" "}
                <strong className="text-foreground font-mono">
                  {image2Minutiae}
                </strong>{" "}
                minutiae
              </span>
            </div>
          </div>

          {/* Score badge */}
          <div className="flex gap-2 flex-wrap justify-center">
            <Badge
              variant="outline"
              className="font-mono border-border/60 text-muted-foreground"
            >
              Score: {score.toFixed(4)}
            </Badge>
            <Badge
              variant="outline"
              className={cn("font-mono border-border/60", tier.textColor)}
            >
              Confidence: {tier.label}
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
