"use client";

import { useState } from "react";
import { ShieldCheck, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImageUploader } from "@/components/fingerprint/image-uploader";
import { PatientCard, type MedicalRecord } from "@/components/fingerprint/patient-card";

interface PatientInfo {
  person_id:        string;
  name:             string;
  confidence:       number;
  match_confidence: number;
  medical:          MedicalRecord;
}

interface VerifyError {
  type:    "no_match" | "error";
  message: string;
}

export function VerifyWithMedical() {
  const [image1, setImage1] = useState<File | null>(null);
  const [image2, setImage2] = useState<File | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [patient, setPatient] = useState<PatientInfo | null>(null);
  const [error, setError] = useState<VerifyError | null>(null);

  const handleVerification = async () => {
    if (!image1 || !image2) return;
    setVerifying(true);
    setError(null);
    setPatient(null);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      const formData = new FormData();
      formData.append("image1", image1);
      formData.append("image2", image2);

      // Step 1: Verify identity — cookies are sent automatically (httpOnly JWT)
      const verifyRes = await fetch("/api/verify", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!verifyRes.ok) {
        const errData = await verifyRes.json().catch(() => ({}));
        setError({ type: "error", message: errData.error || `Server error (${verifyRes.status})` });
        return;
      }

      const verifyData = await verifyRes.json();

      if (!verifyData.match || !verifyData.patient) {
        setError({ type: "no_match", message: "Fingerprint did not match any enrolled patient" });
        return;
      }

      // Step 2: Fetch full medical record
      const medicalRes = await fetch(`/api/patient/${verifyData.patient.person_id}/medical`, {
        signal: controller.signal,
      });

      if (!medicalRes.ok) {
        // Match confirmed but medical fetch failed — show partial result
        setPatient({
          ...verifyData.patient,
          medical: verifyData.patient.medical ?? {},
          match_confidence: verifyData.confidence,
        });
        return;
      }

      const medicalData = await medicalRes.json();
      setPatient({
        ...verifyData.patient,
        medical: medicalData.medical ?? {},
        match_confidence: verifyData.confidence,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError({ type: "error", message: "Request timed out. Please try again." });
      } else {
        setError({ type: "error", message: err instanceof Error ? err.message : "Verification failed" });
      }
    } finally {
      clearTimeout(timeout);
      setVerifying(false);
    }
  };

  const canVerify = image1 && image2 && !verifying;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <ImageUploader label="Fingerprint A" onFileSelect={setImage1} accept="image/*" />
        <ImageUploader label="Fingerprint B" onFileSelect={setImage2} accept="image/*" />
      </div>

      <div className="flex justify-center">
        <Button
          size="lg"
          onClick={handleVerification}
          disabled={!canVerify}
          className="min-w-[200px] gap-2"
          aria-busy={verifying}
        >
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Verifying…
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Verify &amp; Load Records
            </>
          )}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3"
        >
          <AlertCircle className="h-5 w-5 text-destructive mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm text-destructive">{error.message}</p>
        </div>
      )}

      {patient && (
        <PatientCard
          person_id={patient.person_id}
          name={patient.name}
          confidence={patient.match_confidence}
          medical={patient.medical}
          editable
          treatmentEditable
        />
      )}
    </div>
  );
}
