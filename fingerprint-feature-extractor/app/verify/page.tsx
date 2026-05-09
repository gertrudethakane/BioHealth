"use client";

import { ShieldCheck, ArrowLeft, Info } from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { NavHeader } from "@/components/fingerprint/nav-header";
import { Footer } from "@/components/fingerprint/footer";
import { VerifyWithMedical } from "@/components/verify/verify-with-medical";

export default function VerifyPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <NavHeader />

      <main id="main-content" className="flex-1 mx-auto max-w-4xl w-full px-6 py-10">
        <div className="flex flex-col gap-8">

          {/* Page header */}
          <div className="flex flex-col gap-3">
            <Link
              href="/"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>

            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-primary/15 p-3 ring-1 ring-primary/20">
                <ShieldCheck className="h-7 w-7 text-primary" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  1:1 Verification
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Compare two fingerprints to determine if they belong to the same person
                </p>
              </div>
            </div>
          </div>

          {/* Info banner */}
          <div className="flex items-start gap-3 rounded-xl bg-primary/5 border border-primary/15 px-4 py-3">
            <Info className="h-4 w-4 text-primary mt-0.5 shrink-0" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Uses an{" "}
              <strong className="text-foreground font-semibold">SVM classifier</strong> with
              RBF kernel on 128-dimensional minutiae feature vectors extracted from each image.
              A confirmed match automatically loads the patient&apos;s full medical record.
            </p>
          </div>

          {/* Verification + medical record */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base">Upload Fingerprints</CardTitle>
              <CardDescription>
                Select two fingerprint images to compare. Supported formats: TIF, BMP, PNG, JPG.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <VerifyWithMedical />
            </CardContent>
          </Card>

        </div>
      </main>

      <Footer />
    </div>
  );
}
