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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ImageUploader } from "./image-uploader";
import { QualityChecker } from "./quality-checker";
import {
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  User,
  Fingerprint,
  Upload,
  Heart,
  Phone,
  Plus,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface EnrollmentData {
  personId: string;
  name: string;
  fingerprints: File[];
  // Demographics
  dateOfBirth?: string;
  gender?: string;
  nationalId?: string;
  phone?: string;
  email?: string;
  address?: string;
  // Medical
  bloodType?: string;
  allergies?: string[];
  medications?: string[];
  conditions?: string[];
  primaryPhysician?: string;
  primaryHospital?: string;
  insurance?: string;
  dnr?: boolean;
  notes?: string;
  // Emergency contacts
  emergencyContacts?: EmergencyContact[];
}

interface EnrollmentWizardProps {
  onComplete?: (data: EnrollmentData) => Promise<void>;
}

const STEPS = [
  { id: 1, title: "Personal Info",      icon: <User className="h-5 w-5" /> },
  { id: 2, title: "Fingerprints",       icon: <Upload className="h-5 w-5" /> },
  { id: 3, title: "Medical Profile",    icon: <Heart className="h-5 w-5" /> },
  { id: 4, title: "Emergency Contacts", icon: <Phone className="h-5 w-5" /> },
  { id: 5, title: "Review & Confirm",   icon: <CheckCircle2 className="h-5 w-5" /> },
];

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function TagInput({
  label,
  placeholder,
  tags,
  onAdd,
  onRemove,
  variant = "default",
}: {
  label: string;
  placeholder: string;
  tags: string[];
  onAdd: (val: string) => void;
  onRemove: (i: number) => void;
  variant?: "default" | "destructive" | "warning";
}) {
  const [input, setInput] = useState("");

  const submit = () => {
    const v = input.trim();
    if (v && !tags.includes(v)) onAdd(v);
    setInput("");
  };

  return (
    <div>
      <Label className="text-sm">{label}</Label>
      <div className="flex gap-2 mt-1">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
        />
        <Button type="button" variant="outline" size="sm" onClick={submit}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {tags.map((tag, i) => (
            <span
              key={i}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1",
                variant === "destructive" && "bg-destructive/15 text-destructive ring-destructive/30",
                variant === "warning"     && "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 ring-yellow-500/30",
                variant === "default"     && "bg-muted text-muted-foreground ring-border/60"
              )}
            >
              {tag}
              <button type="button" onClick={() => onRemove(i)} className="hover:opacity-70">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function EnrollmentWizard({ onComplete }: EnrollmentWizardProps) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 — Personal
  const [personId, setPersonId]       = useState("");
  const [name, setName]               = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender]           = useState("");
  const [nationalId, setNationalId]   = useState("");
  const [phone, setPhone]             = useState("");
  const [email, setEmail]             = useState("");
  const [address, setAddress]         = useState("");

  // Step 2 — Fingerprints
  const [fingerprints, setFingerprints] = useState<File[]>([]);

  // Step 3 — Medical
  const [bloodType, setBloodType]               = useState("");
  const [allergies, setAllergies]               = useState<string[]>([]);
  const [medications, setMedications]           = useState<string[]>([]);
  const [conditions, setConditions]             = useState<string[]>([]);
  const [primaryPhysician, setPrimaryPhysician] = useState("");
  const [primaryHospital, setPrimaryHospital]   = useState("");
  const [insurance, setInsurance]               = useState("");
  const [dnr, setDnr]                           = useState(false);
  const [notes, setNotes]                       = useState("");

  // Step 4 — Emergency contacts
  const [contacts, setContacts]   = useState<EmergencyContact[]>([]);
  const [ecName, setEcName]       = useState("");
  const [ecRelation, setEcRelation] = useState("");
  const [ecPhone, setEcPhone]     = useState("");

  const addContact = () => {
    if (!ecName.trim() || !ecPhone.trim()) return;
    setContacts([...contacts, { name: ecName.trim(), relation: ecRelation.trim(), phone: ecPhone.trim() }]);
    setEcName(""); setEcRelation(""); setEcPhone("");
  };

  const removeContact = (i: number) => setContacts(contacts.filter((_, idx) => idx !== i));

  const handleNext = () => {
    setError(null);
    if (step === 1 && (!personId.trim() || !name.trim())) {
      setError("Subject ID and Full Name are required.");
      return;
    }
    if (step === 2 && fingerprints.length < 2) {
      setError("Please upload at least 2 fingerprint images.");
      return;
    }
    setStep(step + 1);
  };

  const handleBack = () => { setError(null); setStep(step - 1); };

  const handleConfirm = async () => {
    if (!onComplete) return;
    setLoading(true);
    setError(null);
    try {
      await onComplete({
        personId, name, fingerprints,
        dateOfBirth: dateOfBirth || undefined,
        gender: gender || undefined,
        nationalId: nationalId || undefined,
        phone: phone || undefined,
        email: email || undefined,
        address: address || undefined,
        bloodType: bloodType || undefined,
        allergies: allergies.length ? allergies : undefined,
        medications: medications.length ? medications : undefined,
        conditions: conditions.length ? conditions : undefined,
        primaryPhysician: primaryPhysician || undefined,
        primaryHospital: primaryHospital || undefined,
        insurance: insurance || undefined,
        dnr,
        notes: notes || undefined,
        emergencyContacts: contacts.length ? contacts : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrollment failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Patient Enrollment Wizard</CardTitle>
        <CardDescription>Step {step} of {STEPS.length} — {STEPS[step - 1].title}</CardDescription>
      </CardHeader>

      <CardContent>
        {/* Step indicator */}
        <div className="flex items-center mb-8 gap-1">
          {STEPS.map((s, idx) => (
            <div key={s.id} className="flex items-center flex-1">
              <div className={cn(
                "flex items-center justify-center w-9 h-9 rounded-full text-xs font-semibold shrink-0 transition-colors",
                step > s.id  && "bg-primary text-primary-foreground",
                step === s.id && "bg-primary text-primary-foreground ring-4 ring-primary/20",
                step < s.id  && "bg-muted text-muted-foreground"
              )}>
                {step > s.id ? <CheckCircle2 className="h-4 w-4" /> : s.icon}
              </div>
              {idx < STEPS.length - 1 && (
                <div className={cn("flex-1 h-0.5 mx-1 transition-colors", step > s.id ? "bg-primary" : "bg-muted")} />
              )}
            </div>
          ))}
        </div>

        {/* ── Step 1: Personal Info ── */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label htmlFor="personId">Subject / Patient ID <span className="text-destructive">*</span></Label>
                <Input id="personId" value={personId} onChange={e => setPersonId(e.target.value)}
                  placeholder="e.g., PAT-001" className="mt-1" />
              </div>
              <div className="col-span-2">
                <Label htmlFor="name">Full Name <span className="text-destructive">*</span></Label>
                <Input id="name" value={name} onChange={e => setName(e.target.value)}
                  placeholder="e.g., John Doe" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="dob">Date of Birth</Label>
                <Input id="dob" type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="gender">Gender</Label>
                <select id="gender" value={gender} onChange={e => setGender(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm">
                  <option value="">Select…</option>
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
              <div>
                <Label htmlFor="nationalId">National ID</Label>
                <Input id="nationalId" value={nationalId} onChange={e => setNationalId(e.target.value)}
                  placeholder="e.g., 123456789" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" value={phone} onChange={e => setPhone(e.target.value)}
                  placeholder="+1-555-0123" className="mt-1" />
              </div>
              <div className="col-span-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="john@example.com" className="mt-1" />
              </div>
              <div className="col-span-2">
                <Label htmlFor="address">Address</Label>
                <Input id="address" value={address} onChange={e => setAddress(e.target.value)}
                  placeholder="123 Main St, City, State" className="mt-1" />
              </div>
            </div>
          </div>
        )}

        {/* ── Step 2: Fingerprints ── */}
        {step === 2 && (
          <div className="space-y-6">
            <QualityChecker minQuality={30} showPreview={true}
              onFileSelect={(file, quality) => {
                if (quality.passes_threshold && fingerprints.length < 4)
                  setFingerprints(prev => [...prev, file]);
              }}
            />
            {fingerprints.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Captured ({fingerprints.length}/4)</Label>
                <div className="grid grid-cols-2 gap-2">
                  {fingerprints.map((f, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
                      <Fingerprint className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-sm truncate flex-1">{f.name}</span>
                      <button onClick={() => setFingerprints(prev => prev.filter((_, idx) => idx !== i))}
                        className="text-muted-foreground hover:text-destructive transition-colors">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Step 3: Medical Profile ── */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="bloodType">Blood Type</Label>
                <select id="bloodType" value={bloodType} onChange={e => setBloodType(e.target.value)}
                  className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm">
                  <option value="">Unknown / Not recorded</option>
                  {BLOOD_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex items-end gap-3 pb-1">
                <input id="dnr" type="checkbox" checked={dnr} onChange={e => setDnr(e.target.checked)}
                  className="h-4 w-4 mt-1" />
                <Label htmlFor="dnr" className="text-sm cursor-pointer">
                  Do Not Resuscitate (DNR)
                </Label>
              </div>
            </div>

            <TagInput label="Allergies" placeholder="e.g., Penicillin (press Enter)"
              tags={allergies}
              onAdd={v => setAllergies(prev => [...prev, v])}
              onRemove={i => setAllergies(prev => prev.filter((_, idx) => idx !== i))}
              variant="destructive"
            />
            <TagInput label="Current Medications" placeholder="e.g., Metformin 500mg"
              tags={medications}
              onAdd={v => setMedications(prev => [...prev, v])}
              onRemove={i => setMedications(prev => prev.filter((_, idx) => idx !== i))}
            />
            <TagInput label="Known Conditions" placeholder="e.g., Type 2 Diabetes"
              tags={conditions}
              onAdd={v => setConditions(prev => [...prev, v])}
              onRemove={i => setConditions(prev => prev.filter((_, idx) => idx !== i))}
              variant="warning"
            />

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="physician">Primary Physician</Label>
                <Input id="physician" value={primaryPhysician} onChange={e => setPrimaryPhysician(e.target.value)}
                  placeholder="Dr. Smith" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="hospital">Primary Hospital</Label>
                <Input id="hospital" value={primaryHospital} onChange={e => setPrimaryHospital(e.target.value)}
                  placeholder="City General Hospital" className="mt-1" />
              </div>
              <div className="col-span-2">
                <Label htmlFor="insurance">Insurance</Label>
                <Input id="insurance" value={insurance} onChange={e => setInsurance(e.target.value)}
                  placeholder="BlueCross #XYZ-123" className="mt-1" />
              </div>
              <div className="col-span-2">
                <Label htmlFor="notes">Clinical Notes</Label>
                <textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)}
                  placeholder="Any additional notes for first responders…"
                  rows={3}
                  className="w-full mt-1 px-3 py-2 border border-input rounded-md bg-background text-sm resize-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* ── Step 4: Emergency Contacts ── */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-3">
              <p className="text-sm font-semibold">Add Emergency Contact</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label className="text-sm">Full Name</Label>
                  <Input value={ecName} onChange={e => setEcName(e.target.value)}
                    placeholder="Jane Doe" className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Relation</Label>
                  <Input value={ecRelation} onChange={e => setEcRelation(e.target.value)}
                    placeholder="Wife, Parent…" className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Phone</Label>
                  <Input value={ecPhone} onChange={e => setEcPhone(e.target.value)}
                    placeholder="+1-555-0100" className="mt-1" />
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addContact}
                disabled={!ecName.trim() || !ecPhone.trim()} className="gap-2">
                <Plus className="h-4 w-4" /> Add Contact
              </Button>
            </div>

            {contacts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No emergency contacts added yet. (Optional)
              </p>
            ) : (
              <div className="space-y-2">
                {contacts.map((c, i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg border border-border/60 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">{c.name}
                        {c.relation && <span className="text-muted-foreground font-normal ml-1.5">({c.relation})</span>}
                      </p>
                      <p className="text-xs text-primary font-mono mt-0.5">{c.phone}</p>
                    </div>
                    <button onClick={() => removeContact(i)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Step 5: Review & Confirm ── */}
        {step === 5 && (
          <div className="space-y-4 text-sm">
            {/* Identity */}
            <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-2">
              <p className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-3">Identity</p>
              <div className="grid grid-cols-2 gap-2">
                <div><p className="text-xs text-muted-foreground">ID</p><p className="font-mono font-medium">{personId}</p></div>
                <div><p className="text-xs text-muted-foreground">Name</p><p className="font-medium">{name}</p></div>
                {dateOfBirth && <div><p className="text-xs text-muted-foreground">DOB</p><p>{dateOfBirth}</p></div>}
                {gender && <div><p className="text-xs text-muted-foreground">Gender</p><p>{gender}</p></div>}
                {nationalId && <div><p className="text-xs text-muted-foreground">National ID</p><p className="font-mono">{nationalId}</p></div>}
                {phone && <div><p className="text-xs text-muted-foreground">Phone</p><p>{phone}</p></div>}
              </div>
            </div>

            {/* Fingerprints */}
            <div className="rounded-lg border border-border/60 bg-muted/20 p-4">
              <p className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">Fingerprints</p>
              <div className="flex flex-wrap gap-2">
                {fingerprints.map((f, i) => (
                  <Badge key={i} variant="outline" className="gap-1.5 border-border/60">
                    <Fingerprint className="h-3 w-3 text-primary" />{f.name}
                  </Badge>
                ))}
              </div>
            </div>

            {/* Medical */}
            <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-3">
              <p className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">Medical</p>
              {bloodType && <div><p className="text-xs text-muted-foreground">Blood Type</p><p className="font-bold text-blue-500">{bloodType}</p></div>}
              {dnr && <p className="text-destructive font-semibold text-xs">⚠ DNR — Do Not Resuscitate</p>}
              {allergies.length > 0 && (
                <div><p className="text-xs text-muted-foreground mb-1">Allergies</p>
                  <div className="flex flex-wrap gap-1">{allergies.map(a => <span key={a} className="text-xs bg-destructive/15 text-destructive rounded-full px-2 py-0.5">{a}</span>)}</div>
                </div>
              )}
              {medications.length > 0 && (
                <div><p className="text-xs text-muted-foreground mb-1">Medications</p>
                  <div className="flex flex-wrap gap-1">{medications.map(m => <span key={m} className="text-xs bg-muted rounded-full px-2 py-0.5">{m}</span>)}</div>
                </div>
              )}
              {conditions.length > 0 && (
                <div><p className="text-xs text-muted-foreground mb-1">Conditions</p>
                  <div className="flex flex-wrap gap-1">{conditions.map(c => <span key={c} className="text-xs bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 rounded-full px-2 py-0.5">{c}</span>)}</div>
                </div>
              )}
              {primaryPhysician && <div><p className="text-xs text-muted-foreground">Physician</p><p>{primaryPhysician}</p></div>}
              {primaryHospital && <div><p className="text-xs text-muted-foreground">Hospital</p><p>{primaryHospital}</p></div>}
              {insurance && <div><p className="text-xs text-muted-foreground">Insurance</p><p>{insurance}</p></div>}
              {notes && <div><p className="text-xs text-muted-foreground">Notes</p><p className="text-xs">{notes}</p></div>}
              {!bloodType && !allergies.length && !medications.length && !conditions.length && (
                <p className="text-xs text-muted-foreground italic">No medical data entered.</p>
              )}
            </div>

            {/* Emergency contacts */}
            {contacts.length > 0 && (
              <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-2">
                <p className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-2">Emergency Contacts</p>
                {contacts.map((c, i) => (
                  <p key={i} className="text-sm">
                    <span className="font-medium">{c.name}</span>
                    {c.relation && <span className="text-muted-foreground"> ({c.relation})</span>}
                    <span className="font-mono text-primary ml-2">{c.phone}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 px-4 py-3 mt-4">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        {/* Progress bar */}
        <div className="mt-6 mb-4 h-1 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-primary transition-all duration-300"
            style={{ width: `${(step / STEPS.length) * 100}%` }} />
        </div>

        {/* Nav buttons */}
        <div className="flex justify-between gap-3">
          <Button variant="outline" onClick={handleBack} disabled={step === 1}>
            <ChevronLeft className="h-4 w-4 mr-1" /> Back
          </Button>
          {step < STEPS.length ? (
            <Button onClick={handleNext}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button onClick={handleConfirm} disabled={loading} className="min-w-[140px]">
              {loading ? "Enrolling…" : "Confirm & Enroll"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
