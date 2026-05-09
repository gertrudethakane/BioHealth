"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Droplets,
  Phone,
  Pill,
  Activity,
  UserCheck,
  Building2,
  ShieldAlert,
  Stethoscope,
  CreditCard,
  FileText,
  CheckCircle2,
  XCircle,
  Pencil,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface MedicalRecord {
  blood_type?: string;
  allergies?: string[];
  medications?: string[];
  ailments?: string[];
  emergency_contacts?: EmergencyContact[];
  primary_physician?: string;
  primary_hospital?: string;
  insurance?: string;
  dnr?: boolean;
  notes?: string;
  treatment_log?: string;
  updated_at?: string;
}

export interface PatientCardProps {
  person_id:          string;
  name:               string;
  confidence:         number;
  medical:            MedicalRecord;
  editable?:          boolean;
  treatmentEditable?: boolean;
}

function Section({
  icon: Icon,
  title,
  className,
  children,
}: {
  icon: React.ElementType;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-lg border border-border/50 bg-muted/20 p-4", className)}>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {title}
      </p>
      {children}
    </div>
  );
}

function PillBadge({
  label,
  variant = "default",
}: {
  label: string;
  variant?: "default" | "destructive" | "warning";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1",
        variant === "destructive" &&
          "bg-destructive/15 text-destructive ring-destructive/30",
        variant === "warning" &&
          "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 ring-yellow-500/30",
        variant === "default" &&
          "bg-muted text-muted-foreground ring-border/60"
      )}
    >
      {label}
    </span>
  );
}

export function PatientCard({ person_id, name, confidence, medical, editable = false, treatmentEditable = false }: PatientCardProps) {
  const [editing, setEditing]       = useState(false);
  const [noteText, setNoteText]     = useState(medical.notes ?? "");
  const [saving, setSaving]         = useState(false);
  const [saveError, setSaveError]   = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [currentNotes, setCurrentNotes] = useState(medical.notes);

  // Treatment log state
  const [treatmentNote, setTreatmentNote]       = useState("");
  const [addingTreatment, setAddingTreatment]   = useState(false);
  const [treatmentError, setTreatmentError]     = useState<string | null>(null);
  const [treatmentSuccess, setTreatmentSuccess] = useState(false);
  const [treatmentLog, setTreatmentLog]         = useState(medical.treatment_log);

  async function handleSaveNote() {
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    try {
      const res = await fetch(`/api/patient/${person_id}/medical`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ notes: noteText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Failed to save notes");
        return;
      }
      setCurrentNotes(noteText.trim() || undefined);
      setSaveSuccess(true);
      setEditing(false);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      setSaveError("Cannot connect to the server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddTreatment() {
    const note = treatmentNote.trim();
    if (!note) return;
    setAddingTreatment(true);
    setTreatmentError(null);
    setTreatmentSuccess(false);
    try {
      const res = await fetch(`/api/patient/${person_id}/treatment`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTreatmentError(data.error || "Failed to save treatment note");
        return;
      }
      setTreatmentLog(data.treatment_log);
      setTreatmentNote("");
      setTreatmentSuccess(true);
      setTimeout(() => setTreatmentSuccess(false), 3000);
    } catch {
      setTreatmentError("Cannot connect to the server.");
    } finally {
      setAddingTreatment(false);
    }
  }

  const hasMedical = Object.keys(medical).length > 0;
  const hasAllergies = medical.allergies && medical.allergies.length > 0;
  const hasMedications = medical.medications && medical.medications.length > 0;
  const hasAilments = medical.ailments && medical.ailments.length > 0;
  const hasEmergencyContacts =
    medical.emergency_contacts && medical.emergency_contacts.length > 0;

  const confidenceColor =
    confidence >= 70
      ? "text-green-400"
      : confidence >= 40
      ? "text-yellow-400"
      : "text-destructive";

  return (
    <div
      role="region"
      aria-label={`Patient record for ${name}`}
      className="rounded-xl border-2 border-green-500/40 bg-background overflow-hidden"
    >
      {/* ── Header ── */}
      <div className="bg-green-500/10 border-b border-green-500/25 px-6 py-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="rounded-full bg-green-500/20 p-3 ring-2 ring-green-500/30">
              <UserCheck className="h-7 w-7 text-green-500" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-green-600 dark:text-green-400 mb-0.5">
                Patient Identified
              </p>
              <h2 className="text-2xl font-bold text-foreground">{name}</h2>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">ID: {person_id}</p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-0.5">
              Confidence
            </p>
            <p className={cn("text-3xl font-bold font-mono", confidenceColor)}>
              {confidence.toFixed(1)}%
            </p>
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="p-6 flex flex-col gap-4">
        {!hasMedical && (
          <div className="flex items-center gap-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-4 py-3">
            <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0" aria-hidden="true" />
            <p className="text-sm text-yellow-700 dark:text-yellow-400">
              No medical record on file for this patient.
            </p>
          </div>
        )}

        {/* Critical row: blood type + allergies */}
        {(medical.blood_type || hasAllergies) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {medical.blood_type && (
              <Section icon={Droplets} title="Blood Type" className="border-blue-500/30 bg-blue-500/5">
                <p className="text-3xl font-bold font-mono text-blue-500">
                  {medical.blood_type}
                </p>
              </Section>
            )}

            {hasAllergies && (
              <Section
                icon={ShieldAlert}
                title="Allergies"
                className="border-destructive/40 bg-destructive/5"
              >
                <div className="flex flex-wrap gap-2">
                  {medical.allergies!.map((a) => (
                    <PillBadge key={a} label={a} variant="destructive" />
                  ))}
                </div>
              </Section>
            )}
          </div>
        )}

        {/* Medications */}
        {hasMedications && (
          <Section icon={Pill} title="Current Medications">
            <div className="flex flex-wrap gap-2">
              {medical.medications!.map((m) => (
                <PillBadge key={m} label={m} variant="default" />
              ))}
            </div>
          </Section>
        )}

        {/* Ailments / Active Conditions */}
        {hasAilments && (
          <Section icon={Activity} title="Active Ailments / Conditions">
            <div className="flex flex-wrap gap-2">
              {medical.ailments!.map((c) => (
                <PillBadge key={c} label={c} variant="warning" />
              ))}
            </div>
          </Section>
        )}

        {/* Emergency contacts */}
        {hasEmergencyContacts && (
          <Section icon={Phone} title="Emergency Contacts">
            <div className="flex flex-col gap-2">
              {medical.emergency_contacts!.map((ec, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between flex-wrap gap-2 text-sm"
                >
                  <span className="font-medium text-foreground">
                    {ec.name}
                    {ec.relation && (
                      <span className="text-muted-foreground font-normal ml-1.5">
                        ({ec.relation})
                      </span>
                    )}
                  </span>
                  {ec.phone && (
                    <a
                      href={`tel:${ec.phone}`}
                      className="font-mono text-primary hover:underline"
                    >
                      {ec.phone}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* Footer row: physician / hospital / insurance / DNR */}
        {(medical.primary_physician ||
          medical.primary_hospital ||
          medical.insurance ||
          medical.dnr !== undefined) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {medical.primary_physician && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <Stethoscope className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block text-xs uppercase tracking-wider mb-0.5">
                    Physician
                  </span>
                  <span className="text-foreground font-medium">
                    {medical.primary_physician}
                  </span>
                </span>
              </div>
            )}
            {medical.primary_hospital && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <Building2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block text-xs uppercase tracking-wider mb-0.5">
                    Hospital
                  </span>
                  <span className="text-foreground font-medium">
                    {medical.primary_hospital}
                  </span>
                </span>
              </div>
            )}
            {medical.insurance && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <CreditCard className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block text-xs uppercase tracking-wider mb-0.5">
                    Insurance
                  </span>
                  <span className="text-foreground font-medium">{medical.insurance}</span>
                </span>
              </div>
            )}
            {medical.dnr !== undefined && (
              <div className="flex items-start gap-2 text-muted-foreground">
                {medical.dnr ? (
                  <XCircle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-green-500" aria-hidden="true" />
                )}
                <span>
                  <span className="block text-xs uppercase tracking-wider mb-0.5">DNR</span>
                  <span
                    className={cn(
                      "font-semibold",
                      medical.dnr ? "text-destructive" : "text-green-500"
                    )}
                  >
                    {medical.dnr ? "Do Not Resuscitate" : "Resuscitate"}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Notes — read-only or editable */}
        {(currentNotes || editable) && (
          <Section icon={FileText} title="Notes">
            {editing ? (
              <div className="flex flex-col gap-3">
                <textarea
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  rows={4}
                  placeholder="Add clinical notes for first responders…"
                  className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {saveError && (
                  <p className="text-xs text-destructive">{saveError}</p>
                )}
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" size="sm"
                    onClick={() => { setEditing(false); setNoteText(currentNotes ?? ""); setSaveError(null); }}
                    disabled={saving}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleSaveNote} disabled={saving} className="gap-1.5">
                    {saving ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Saving…</> : "Save Notes"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-foreground leading-relaxed flex-1">
                  {currentNotes ?? <span className="text-muted-foreground italic">No notes recorded.</span>}
                </p>
                {editable && (
                  <button onClick={() => { setEditing(true); setSaveSuccess(false); }}
                    className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label="Edit notes">
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
            {saveSuccess && (
              <p className="text-xs text-green-500 mt-1">Notes saved successfully.</p>
            )}
          </Section>
        )}

        {/* Treatment log */}
        {(treatmentLog || treatmentEditable) && (
          <Section icon={Activity} title="Treatment Log">
            {treatmentLog && (
              <pre className="text-xs text-foreground whitespace-pre-wrap font-mono leading-relaxed mb-3 max-h-48 overflow-y-auto">
                {treatmentLog}
              </pre>
            )}
            {treatmentEditable && (
              <div className="flex flex-col gap-2 border-t border-border/40 pt-3 mt-1">
                <p className="text-xs text-muted-foreground font-medium">Log treatment or medication administered:</p>
                <textarea
                  value={treatmentNote}
                  onChange={e => setTreatmentNote(e.target.value)}
                  rows={3}
                  placeholder="e.g., Administered 500mg Paracetamol IV at 14:32. Patient responsive…"
                  className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background resize-none focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {treatmentError && <p className="text-xs text-destructive">{treatmentError}</p>}
                {treatmentSuccess && <p className="text-xs text-green-500">Treatment note recorded.</p>}
                <div className="flex justify-end">
                  <Button size="sm" onClick={handleAddTreatment}
                    disabled={addingTreatment || !treatmentNote.trim()}
                    className="gap-1.5">
                    {addingTreatment
                      ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Saving…</>
                      : "Log Treatment"}
                  </Button>
                </div>
              </div>
            )}
          </Section>
        )}

        {/* Last updated */}
        {medical.updated_at && (
          <p className="text-xs text-muted-foreground text-right">
            Record last updated:{" "}
            {new Date(medical.updated_at).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
