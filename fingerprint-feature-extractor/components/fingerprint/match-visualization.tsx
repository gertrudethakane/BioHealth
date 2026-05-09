"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Eye, Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface MinutiaPoint {
  x: number;
  y: number;
  type: "termination" | "bifurcation";
  matched?: boolean;
}

interface MatchVisualizationProps {
  image1Src: string;
  image2Src: string;
  image1Minutiae?: MinutiaPoint[];
  image2Minutiae?: MinutiaPoint[];
  matchScore?: number;
  matchCount?: number;
  totalMinutiae?: number;
}

export function MatchVisualization({
  image1Src,
  image2Src,
  image1Minutiae = [],
  image2Minutiae = [],
  matchScore = 0,
  matchCount = 0,
  totalMinutiae = 0,
}: MatchVisualizationProps) {
  const [expanded, setExpanded] = useState(true);
  const [showMinutiae, setShowMinutiae] = useState(true);
  const [activeImage, setActiveImage] = useState<1 | 2 | "both">("both");

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Match Visualization</CardTitle>
            <CardDescription>
              Overlay minutiae points to compare fingerprints
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </Button>
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-sm text-muted-foreground">Match Score</p>
              <p className="text-2xl font-bold text-primary mt-1">
                {matchScore.toFixed(2)}
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-sm text-muted-foreground">Matched Points</p>
              <p className="text-2xl font-bold text-green-600 dark:text-green-400 mt-1">
                {matchCount}
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-sm text-muted-foreground">Total Minutiae</p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                {totalMinutiae}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex gap-2 flex-wrap">
            <Button
              variant={showMinutiae ? "default" : "outline"}
              size="sm"
              onClick={() => setShowMinutiae(!showMinutiae)}
            >
              <Eye className="h-4 w-4 mr-2" />
              {showMinutiae ? "Hide" : "Show"} Minutiae
            </Button>
            <Button
              variant={activeImage === 1 ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveImage(1)}
            >
              Image 1
            </Button>
            <Button
              variant={activeImage === 2 ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveImage(2)}
            >
              Image 2
            </Button>
            <Button
              variant={activeImage === "both" ? "default" : "outline"}
              size="sm"
              onClick={() => setActiveImage("both")}
            >
              Both
            </Button>
            <div className="ml-auto">
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
            </div>
          </div>

          {/* Image display */}
          <div
            className={cn(
              "grid gap-4",
              activeImage === "both" ? "grid-cols-2" : "grid-cols-1"
            )}
          >
            {(activeImage === 1 || activeImage === "both") && (
              <div className="relative group">
                <div className="aspect-square bg-muted rounded-lg overflow-hidden relative">
                  <img
                    src={image1Src}
                    alt="Fingerprint 1"
                    className="w-full h-full object-cover"
                  />

                  {/* Minutiae overlay */}
                  {showMinutiae && image1Minutiae.length > 0 && (
                    <svg
                      className="absolute inset-0 w-full h-full"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      {image1Minutiae.map((point, idx) => (
                        <g key={idx}>
                          {/* Minutia point circle */}
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r="1.5"
                            fill={
                              point.matched
                                ? "rgb(34, 197, 94)" // green
                                : "rgb(59, 130, 246)" // blue
                            }
                            fillOpacity="0.8"
                          />
                          {/* Minutia point border */}
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r="2.5"
                            fill="none"
                            stroke={
                              point.matched
                                ? "rgb(34, 197, 94)"
                                : "rgb(59, 130, 246)"
                            }
                            strokeWidth="0.3"
                            opacity="0.6"
                          />
                          {/* Type indicator */}
                          {point.type === "termination" && (
                            <path
                              d={`M ${point.x - 0.8} ${point.y - 0.8} L ${point.x + 0.8} ${point.y + 0.8}`}
                              stroke={
                                point.matched
                                  ? "rgb(34, 197, 94)"
                                  : "rgb(59, 130, 246)"
                              }
                              strokeWidth="0.2"
                              opacity="0.7"
                            />
                          )}
                        </g>
                      ))}
                    </svg>
                  )}
                </div>
                <Badge className="absolute top-2 left-2">
                  {image1Minutiae.length} minutiae
                </Badge>
              </div>
            )}

            {(activeImage === 2 || activeImage === "both") && (
              <div className="relative group">
                <div className="aspect-square bg-muted rounded-lg overflow-hidden relative">
                  <img
                    src={image2Src}
                    alt="Fingerprint 2"
                    className="w-full h-full object-cover"
                  />

                  {/* Minutiae overlay */}
                  {showMinutiae && image2Minutiae.length > 0 && (
                    <svg
                      className="absolute inset-0 w-full h-full"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      {image2Minutiae.map((point, idx) => (
                        <g key={idx}>
                          {/* Minutia point circle */}
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r="1.5"
                            fill={
                              point.matched
                                ? "rgb(34, 197, 94)" // green
                                : "rgb(59, 130, 246)" // blue
                            }
                            fillOpacity="0.8"
                          />
                          {/* Minutia point border */}
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r="2.5"
                            fill="none"
                            stroke={
                              point.matched
                                ? "rgb(34, 197, 94)"
                                : "rgb(59, 130, 246)"
                            }
                            strokeWidth="0.3"
                            opacity="0.6"
                          />
                          {/* Type indicator */}
                          {point.type === "termination" && (
                            <path
                              d={`M ${point.x - 0.8} ${point.y - 0.8} L ${point.x + 0.8} ${point.y + 0.8}`}
                              stroke={
                                point.matched
                                  ? "rgb(34, 197, 94)"
                                  : "rgb(59, 130, 246)"
                              }
                              strokeWidth="0.2"
                              opacity="0.7"
                            />
                          )}
                        </g>
                      ))}
                    </svg>
                  )}
                </div>
                <Badge className="absolute top-2 left-2">
                  {image2Minutiae.length} minutiae
                </Badge>
              </div>
            )}
          </div>

          {/* Legend */}
          {showMinutiae && (
            <div className="flex flex-wrap gap-4 p-3 bg-muted/50 rounded-lg text-sm">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-500" />
                <span className="text-muted-foreground">Matched Point</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-blue-500" />
                <span className="text-muted-foreground">Unmatched Point</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 border border-muted-foreground" />
                <span className="text-muted-foreground">Termination</span>
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
