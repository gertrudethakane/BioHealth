"use client";

import { useCallback, useState } from "react";
import { Upload, X, Image as ImageIcon, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ImageUploaderProps {
  label: string;
  onFileSelect: (file: File | null) => void;
  accept?: string;
  className?: string;
}

export function ImageUploader({
  label,
  onFileSelect,
  accept = "image/*",
  className,
}: ImageUploaderProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<string | null>(null);

  const handleFile = useCallback(
    (file: File | null) => {
      if (file) {
        const url = URL.createObjectURL(file);
        setPreview(url);
        setFileName(file.name);
        setFileSize(`${(file.size / 1024).toFixed(1)} KB`);
        onFileSelect(file);
      } else {
        if (preview) URL.revokeObjectURL(preview);
        setPreview(null);
        setFileName(null);
        setFileSize(null);
        onFileSelect(null);
      }
    },
    [onFileSelect, preview]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const openFilePicker = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) handleFile(file);
    };
    input.click();
  }, [accept, handleFile]);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label className="text-sm font-semibold text-foreground">{label}</label>

      <div
        role="button"
        tabIndex={0}
        aria-label={`Upload ${label}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => !preview && openFilePicker()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !preview) openFilePicker();
        }}
        className={cn(
          "relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed transition-all duration-200 cursor-pointer min-h-[200px] select-none",
          isDragging
            ? "border-primary bg-primary/8 scale-[1.01] shadow-lg shadow-primary/10"
            : preview
            ? "border-border/80 bg-card cursor-default"
            : "border-border/60 bg-card/50 hover:border-primary/50 hover:bg-primary/5 hover:shadow-md hover:shadow-primary/5"
        )}
      >
        {preview ? (
          /* ── File loaded state ── */
          <div className="flex flex-col items-center gap-3 w-full p-4">
            {/* Thumbnail */}
            <div className="relative w-full max-w-[160px] aspect-square rounded-lg overflow-hidden bg-muted ring-2 ring-border/60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview}
                alt="Fingerprint preview"
                className="w-full h-full object-contain"
              />
            </div>

            {/* File info */}
            <div className="flex flex-col items-center gap-1 text-center">
              <div className="flex items-center gap-1.5 text-xs text-green-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-medium">Ready</span>
              </div>
              <p className="text-xs text-muted-foreground font-mono truncate max-w-[180px]">
                {fileName}
              </p>
              {fileSize && (
                <p className="text-xs text-muted-foreground">{fileSize}</p>
              )}
            </div>

            {/* Remove button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleFile(null);
              }}
              className="absolute top-2.5 right-2.5 h-7 w-7 flex items-center justify-center rounded-full bg-muted/80 hover:bg-destructive/20 hover:text-destructive text-muted-foreground transition-colors duration-150 ring-1 ring-border/60"
              aria-label="Remove image"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          /* ── Empty / drag state ── */
          <div className="flex flex-col items-center gap-4 p-6 text-center pointer-events-none">
            <div
              className={cn(
                "rounded-2xl p-4 transition-colors duration-200",
                isDragging ? "bg-primary/15" : "bg-muted/60"
              )}
            >
              {isDragging ? (
                <ImageIcon
                  className="h-7 w-7 text-primary"
                  aria-hidden="true"
                />
              ) : (
                <Upload
                  className="h-7 w-7 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </div>

            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">
                {isDragging ? "Drop to upload" : "Drop image here"}
              </p>
              <p className="text-xs text-muted-foreground">
                or{" "}
                <span className="text-primary font-medium underline underline-offset-2">
                  browse files
                </span>
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                TIF · BMP · PNG · JPG
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
