"use client";

import { useState, useEffect } from "react";
import {
  Search,
  Loader2,
  AlertCircle,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { ImageUploader } from "@/components/fingerprint/image-uploader";
import { PatientCard, type MedicalRecord } from "@/components/fingerprint/patient-card";

interface IdentifyResult {
  rank:       number;
  subject_id: string;
  name?:      string;
  score:      number;
  confidence: number;
  medical?:   MedicalRecord;
}

interface EnrolledMatch {
  person_id:  string;
  name:       string;
  distance:   number;
  confidence: number;
}

interface IdentifyResponse {
  results:          IdentifyResult[];
  top_match:        IdentifyResult | null;
  top_source?:      string;
  enrolled_matches: EnrolledMatch[];
  query_minutiae:   number;
  error?:           string;
}

interface ResolvedPatient {
  person_id:  string;
  name:       string;
  confidence: number;
  medical:    MedicalRecord;
}

const ROLE_RANK: Record<string, number> = { first_responder: 0, nurse: 1, admin: 2 };

async function fetchMedical(
  pid: string,
  signal: AbortSignal,
): Promise<MedicalRecord> {
  const res = await fetch(`/api/patient/${pid}/medical`, { signal });
  if (!res.ok) return {};
  const data = await res.json();
  return data.medical ?? {};
}

export function IdentifyWithMedical() {
  const [image, setImage]               = useState<File | null>(null);
  const [loading, setLoading]           = useState(false);
  const [medicalLoading, setMedicalLoading] = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const [patient, setPatient]           = useState<ResolvedPatient | null>(null);
  const [response, setResponse]         = useState<IdentifyResponse | null>(null);
  const [role, setRole]                 = useState<string>("first_responder");

  useEffect(() => {
    const match = document.cookie.match(/(?:^|; )biohealth_role=([^;]*)/);
    if (match) setRole(decodeURIComponent(match[1]));
  }, []);

  const canEditNotes = (ROLE_RANK[role] ?? 0) >= ROLE_RANK["nurse"];

  async function handleIdentify() {
    if (!image) return;
    setLoading(true);
    setError(null);
    setPatient(null);
    setResponse(null);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      const formData = new FormData();
      formData.append("image", image);

      // Step 1: Identify
      const identifyRes = await fetch("/api/identify", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!identifyRes.ok) {
        const errData = await identifyRes.json().catch(() => ({}));
        setError(errData.error || `Server error (${identifyRes.status})`);
        return;
      }

      const data: IdentifyResponse = await identifyRes.json();

      if (data.error) {
        setError(data.error);
        return;
      }

      setResponse(data);
      setLoading(false);

      // Step 2: Resolve the best enrolled match to show as PatientCard.
      // Priority: server's top_match when top_source is "enrolled",
      // otherwise promote the top enrolled_match if it beats the gallery confidence.
      const galleryConf   = data.top_match?.confidence ?? 0;
      const topEnrolled   = data.enrolled_matches[0] ?? null;
      const enrolledConf  = topEnrolled?.confidence ?? 0;

      const enrolledWins =
        data.top_source === "enrolled" ||
        (topEnrolled && enrolledConf > galleryConf);

      if (enrolledWins && topEnrolled) {
        const pid  = data.top_source === "enrolled"
          ? (data.top_match?.subject_id ?? topEnrolled.person_id)
          : topEnrolled.person_id;
        const name = data.top_source === "enrolled"
          ? (data.top_match?.name ?? topEnrolled.name)
          : topEnrolled.name;
        const conf = data.top_source === "enrolled"
          ? (data.top_match?.confidence ?? enrolledConf)
          : enrolledConf;

        setMedicalLoading(true);
        const medical = await fetchMedical(pid, controller.signal);
        setPatient({ person_id: pid, name, confidence: conf, medical });
        setMedicalLoading(false);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Request timed out. Please try again.");
      } else {
        setError("Failed to connect to the server. Make sure the Python server is running.");
      }
    } finally {
      clearTimeout(timeout);
      setLoading(false);
      setMedicalLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Upload + button */}
      <div className="max-w-xs mx-auto w-full">
        <ImageUploader
          label="Query Fingerprint"
          onFileSelect={setImage}
          accept="image/*"
        />
      </div>

      <div className="flex justify-center">
        <Button
          size="lg"
          onClick={handleIdentify}
          disabled={!image || loading}
          className="min-w-[200px] gap-2"
          aria-busy={loading}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Searching gallery…
            </>
          ) : (
            <>
              <Search className="h-4 w-4" aria-hidden="true" />
              Identify
            </>
          )}
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3"
        >
          <AlertCircle className="h-5 w-5 text-destructive mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {/* Results */}
      {response && (
        <div className="flex flex-col gap-6">

          {/* Top match */}
          {medicalLoading ? (
            <div className="flex items-center justify-center gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Loading medical record…</p>
            </div>
          ) : patient ? (
            <PatientCard
              person_id={patient.person_id}
              name={patient.name}
              confidence={patient.confidence}
              medical={patient.medical}
              editable={canEditNotes}
              treatmentEditable
            />
          ) : response.top_match ? (
            <Card className="border-2 border-primary/40">
              <CardContent className="p-6">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div className="flex items-center gap-4">
                    <div className="rounded-full bg-primary/15 p-3.5 ring-2 ring-primary/20">
                      <Trophy className="h-7 w-7 text-primary" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                        Best Match
                      </p>
                      <p className="text-2xl font-bold font-mono text-foreground mt-0.5">
                        {response.top_match.subject_id}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Rank #{response.top_match.rank} · not in enrolled database
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                      Confidence
                    </p>
                    <p className="text-4xl font-bold font-mono text-primary mt-0.5">
                      {response.top_match.confidence.toFixed(1)}%
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div
              role="alert"
              className="flex items-center gap-3 rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-4 py-3"
            >
              <AlertCircle className="h-4 w-4 text-yellow-500 shrink-0" aria-hidden="true" />
              <p className="text-sm text-yellow-700 dark:text-yellow-400">
                No match found above the confidence threshold.
              </p>
            </div>
          )}


        </div>
      )}
    </div>
  );
}
