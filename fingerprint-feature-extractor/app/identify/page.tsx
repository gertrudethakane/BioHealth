"use client";

import { Search, ArrowLeft, Info } from "lucide-react";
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
import { IdentifyWithMedical } from "@/components/identify/identify-with-medical";

export default function IdentifyPage() {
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
              <div className="rounded-xl bg-secondary/15 p-3 ring-1 ring-secondary/20">
                <Search className="h-7 w-7 text-secondary" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  1:N Identification
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Search the gallery to find who a fingerprint belongs to
                </p>
              </div>
            </div>
          </div>

          {/* Info banner */}
          <div className="flex items-start gap-3 rounded-xl bg-secondary/5 border border-secondary/15 px-4 py-3">
            <Info className="h-4 w-4 text-secondary mt-0.5 shrink-0" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Uses a{" "}
              <strong className="text-foreground font-semibold">KNN classifier</strong> with
              distance-weighted voting. Returns the top-5 ranked candidates from the enrolled
              gallery. Enrolled matches automatically load the patient&apos;s full medical record.
            </p>
          </div>

          {/* Identification + medical record */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base">Upload Fingerprint</CardTitle>
              <CardDescription>
                Select a fingerprint image to search against the enrolled gallery.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <IdentifyWithMedical />
            </CardContent>
          </Card>

        </div>
      </main>

      <Footer />
    </div>
  );
}
