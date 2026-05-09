"use client";

import { useState } from "react";
import { ArrowLeft, UserPlus, CheckCircle2, LayoutDashboard, AlertTriangle, Copy, Check } from "lucide-react";
import Link from "next/link";
import { NavHeader } from "@/components/fingerprint/nav-header";
import { Footer } from "@/components/fingerprint/footer";
import { EnrollmentWizard, type EnrollmentData } from "@/components/fingerprint/enrollment-wizard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type EnrollState =
  | { status: "idle" }
  | { status: "complete"; personId: string; name: string; templates: number; hasMedical: boolean }
  | { status: "partial"; personId: string; name: string; templates: number; medicalError: string };

export default function EnrollPage() {
  const [enrollState, setEnrollState] = useState<EnrollState>({ status: "idle" });
  const [copied, setCopied] = useState(false);

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEnrollmentComplete = async (data: EnrollmentData) => {
    let finalPersonId = data.personId;
    let totalTemplates = 0;

    // 1 — Enroll each fingerprint image
    for (const file of data.fingerprints) {
      const formData = new FormData();
      formData.append("person_id", finalPersonId);
      formData.append("name", data.name);
      formData.append("image", file);
      if (data.dateOfBirth) formData.append("date_of_birth", data.dateOfBirth);
      if (data.gender)      formData.append("gender",        data.gender);
      if (data.nationalId)  formData.append("national_id",   data.nationalId);
      if (data.phone)       formData.append("phone",         data.phone);
      if (data.email)       formData.append("email",         data.email);
      if (data.address)     formData.append("address",       data.address);

      const response = await fetch("/api/enroll", { method: "POST", body: formData });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || `Failed to enroll fingerprint ${file.name}`);
      }

      const result = await response.json();
      // Use the server-assigned person_id for all subsequent templates + medical POST
      if (result.person_id) finalPersonId = result.person_id;
      if (result.total_templates) totalTemplates = result.total_templates;
    }

    // 2 — POST medical record if any medical data was entered
    const hasMedical = !!(
      data.bloodType ||
      data.allergies?.length ||
      data.medications?.length ||
      data.conditions?.length ||
      data.emergencyContacts?.length ||
      data.primaryPhysician ||
      data.primaryHospital ||
      data.insurance ||
      data.dnr ||
      data.notes
    );

    if (hasMedical) {
      const medicalPayload: Record<string, unknown> = {};
      if (data.bloodType)                medicalPayload.blood_type          = data.bloodType;
      if (data.allergies?.length)        medicalPayload.allergies           = data.allergies;
      if (data.medications?.length)      medicalPayload.medications         = data.medications;
      if (data.conditions?.length)       medicalPayload.conditions          = data.conditions;
      if (data.emergencyContacts?.length) medicalPayload.emergency_contacts = data.emergencyContacts;
      if (data.primaryPhysician)         medicalPayload.primary_physician   = data.primaryPhysician;
      if (data.primaryHospital)          medicalPayload.primary_hospital    = data.primaryHospital;
      if (data.insurance)                medicalPayload.insurance           = data.insurance;
      if (data.dnr)                      medicalPayload.dnr                 = data.dnr;
      if (data.notes)                    medicalPayload.notes               = data.notes;

      const medRes = await fetch(`/api/patient/${finalPersonId}/medical`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(medicalPayload),
      });

      if (!medRes.ok) {
        const err = await medRes.json().catch(() => ({}));
        // Fingerprints were saved — show partial success so the admin can retry medical separately
        setEnrollState({
          status: "partial",
          personId: finalPersonId,
          name: data.name,
          templates: totalTemplates,
          medicalError: err.error || "Failed to save medical record",
        });
        return;
      }
    }

    setEnrollState({ status: "complete", personId: finalPersonId, name: data.name, templates: totalTemplates, hasMedical });
  };

  const isIdle = enrollState.status === "idle";

  return (
    <div className="min-h-screen flex flex-col">
      <NavHeader />

      <main id="main-content" className="flex-1 mx-auto max-w-4xl w-full px-6 py-10">
        <div className="flex flex-col gap-8">
          {/* Page header */}
          <div className="flex flex-col gap-3">
            <Link href="/"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>

            {isIdle && (
              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-primary/15 p-3 ring-1 ring-primary/20">
                  <UserPlus className="h-7 w-7 text-primary" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">Enroll New Patient</h1>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Register a patient with fingerprints and medical profile
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Requirement cards */}
          {isIdle && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  title: "Quality Requirements",
                  items: ["150 × 150 px minimum", "Full fingerprint visible", "Good ridge contrast", "Clear minutiae patterns"],
                },
                {
                  title: "Images Required",
                  items: ["Minimum: 2 images", "Recommended: 3–4 images", "Different captures", "Improves accuracy"],
                },
                {
                  title: "Supported Formats",
                  items: ["TIFF (.tif)", "BMP (.bmp)", "PNG (.png)", "JPEG (.jpg)"],
                },
              ].map((card) => (
                <Card key={card.title} className="border-border/60 bg-muted/20">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold text-foreground">{card.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="text-sm text-muted-foreground space-y-1.5">
                      {card.items.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <span className="h-1 w-1 rounded-full bg-primary shrink-0" aria-hidden="true" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Full success state */}
          {enrollState.status === "complete" && (
            <div role="alert"
              className="rounded-2xl border border-green-500/30 bg-green-500/8 p-8 flex flex-col items-center text-center gap-5">
              <div className="rounded-full bg-green-500/15 p-5 ring-4 ring-green-500/20">
                <CheckCircle2 className="h-12 w-12 text-green-400" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-green-400">Enrollment Successful</h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-sm mx-auto">
                  {enrollState.templates} fingerprint template{enrollState.templates !== 1 ? "s" : ""} and{" "}
                  {enrollState.hasMedical ? "medical record" : "contact info"} saved for{" "}
                  <span className="font-medium text-foreground">{enrollState.name}</span>.
                </p>
              </div>

              {/* Person ID — prominently displayed for record-keeping */}
              <div className="flex items-center gap-2 rounded-lg border border-green-500/20 bg-green-500/5 px-4 py-2.5">
                <span className="text-xs text-muted-foreground">Patient ID</span>
                <span className="font-mono font-semibold text-foreground">{enrollState.personId}</span>
                <button
                  onClick={() => copyId(enrollState.personId)}
                  className="ml-1 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Copy patient ID"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="flex gap-3 flex-wrap justify-center">
                <Button onClick={() => setEnrollState({ status: "idle" })} className="gap-2">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Enroll Another Patient
                </Button>
                <Button variant="outline" asChild className="gap-2 border-border/60">
                  <Link href="/"><LayoutDashboard className="h-4 w-4" aria-hidden="true" />Back to Dashboard</Link>
                </Button>
              </div>
            </div>
          )}

          {/* Partial success — fingerprints saved but medical failed */}
          {enrollState.status === "partial" && (
            <div role="alert"
              className="rounded-2xl border border-yellow-500/30 bg-yellow-500/8 p-8 flex flex-col items-center text-center gap-5">
              <div className="rounded-full bg-yellow-500/15 p-5 ring-4 ring-yellow-500/20">
                <AlertTriangle className="h-12 w-12 text-yellow-400" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-yellow-400">Fingerprints Saved — Medical Record Failed</h2>
                <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                  {enrollState.templates} fingerprint template{enrollState.templates !== 1 ? "s" : ""} for{" "}
                  <span className="font-medium text-foreground">{enrollState.name}</span> were saved successfully.
                  The medical record could not be saved: <span className="text-yellow-400">{enrollState.medicalError}</span>
                </p>
              </div>

              {/* Person ID — critical here so admin can retry the medical record separately */}
              <div className="flex flex-col items-center gap-1.5">
                <p className="text-xs text-muted-foreground">Record the Patient ID to update the medical record later:</p>
                <div className="flex items-center gap-2 rounded-lg border border-yellow-500/20 bg-yellow-500/5 px-4 py-2.5">
                  <span className="font-mono font-semibold text-foreground text-lg">{enrollState.personId}</span>
                  <button
                    onClick={() => copyId(enrollState.personId)}
                    className="ml-1 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label="Copy patient ID"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-3 flex-wrap justify-center">
                <Button onClick={() => setEnrollState({ status: "idle" })} className="gap-2">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Enroll Another Patient
                </Button>
                <Button variant="outline" asChild className="gap-2 border-border/60">
                  <Link href="/"><LayoutDashboard className="h-4 w-4" aria-hidden="true" />Back to Dashboard</Link>
                </Button>
              </div>
            </div>
          )}

          {/* Wizard */}
          {isIdle && <EnrollmentWizard onComplete={handleEnrollmentComplete} />}
        </div>
      </main>

      <Footer />
    </div>
  );
}
