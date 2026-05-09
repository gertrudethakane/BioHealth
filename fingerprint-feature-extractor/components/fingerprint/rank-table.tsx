"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface IdentifyResult {
  rank: number;
  subject_id: string;
  score: number;
  confidence: number;
}

interface RankTableProps {
  results: IdentifyResult[];
  queryMinutiae: number;
}

export function RankTable({ results, queryMinutiae }: RankTableProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Query fingerprint: {queryMinutiae} minutiae detected
        </p>
        <Badge variant="outline" className="font-mono text-xs">
          Top {results.length} matches
        </Badge>
      </div>

      <div className="rounded-lg border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-16">Rank</TableHead>
              <TableHead>Subject ID</TableHead>
              <TableHead className="text-right">Score</TableHead>
              <TableHead className="w-48">Confidence</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.map((result) => (
              <TableRow
                key={result.rank}
                className={cn(
                  result.rank === 1 && "bg-primary/5 border-l-2 border-l-primary"
                )}
              >
                <TableCell className="font-mono font-bold">
                  #{result.rank}
                </TableCell>
                <TableCell>
                  <span className="font-mono text-foreground">
                    {result.subject_id}
                  </span>
                </TableCell>
                <TableCell className="text-right font-mono">
                  {result.score.toFixed(4)}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          result.rank === 1
                            ? "bg-primary"
                            : result.confidence > 50
                            ? "bg-[hsl(142,71%,45%)]"
                            : "bg-muted-foreground"
                        )}
                        style={{ width: `${result.confidence}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono text-muted-foreground w-12 text-right">
                      {result.confidence.toFixed(1)}%
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
