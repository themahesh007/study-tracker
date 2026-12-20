"use client";

import { useState, type ChangeEvent } from "react";
import { Download, Upload, X } from "lucide-react";
import {
  MAX_BACKUP_BYTES,
  parseBackupJson,
  type StudyTrackerBackup,
} from "@/lib/backup";
import { getLocalDateString } from "@/lib/streak";

interface BackupModalProps {
  onClose: () => void;
  onExport: () => StudyTrackerBackup;
  onImport: (backup: StudyTrackerBackup) => Promise<void>;
}

export function BackupModal({ onClose, onExport, onImport }: BackupModalProps) {
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleDownload = () => {
    setError(null);
    const payload = onExport();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-tracker-backup-${getLocalDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setSuccess("Backup JSON downloaded.");
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_BACKUP_BYTES) {
      setError("File is too large (max 1 MB).");
      return;
    }

    try {
      const text = await file.text();
      setJsonText(text);
    } catch {
      setError("Could not read the selected file.");
    }
  };

  const handleImport = async () => {
    setError(null);
    setSuccess(null);

    const parsed = parseBackupJson(jsonText);
    if (parsed.error || !parsed.data) {
      setError(parsed.error ?? "Invalid backup JSON.");
      return;
    }

    setImporting(true);
    try {
      await onImport(parsed.data);
      const lessonTotal = parsed.data.subjects.reduce(
        (sum, s) => sum + s.lessons.length,
        0
      );
      setSuccess(
        `Imported ${parsed.data.subjects.length} topics and ${lessonTotal} lessons.`
      );
      setJsonText("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not import backup."
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="surface-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="backup-modal-title"
              className="text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Backup &amp; Import
            </h2>
            <p
              className="mt-0.5 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Export a JSON snapshot or import topics from a backup (including
              your old HTML prototype).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            style={{
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className="mt-4 rounded-xl p-4"
          style={{
            backgroundColor: "var(--surface-subtle)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <p
            className="text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Export JSON backup
          </p>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            Saves your topics, lessons, links, completion state, and studied
            dates.
          </p>
          <button
            type="button"
            onClick={handleDownload}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-on-accent)",
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download JSON</span>
          </button>
        </div>

        <div
          className="mt-4 space-y-3 rounded-xl p-4"
          style={{
            backgroundColor: "var(--surface-subtle)",
            border: "1px solid var(--surface-border)",
          }}
        >
          <div>
            <p
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Import JSON backup
            </p>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              Appends validated topics and lessons into your tracker. Supports
              both v1 exports and old prototype JSON.
            </p>
          </div>

          <label
            htmlFor="backup-file-input"
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-3.5 text-sm font-medium"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Choose .json file</span>
            <input
              id="backup-file-input"
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          <textarea
            rows={5}
            value={jsonText}
            onChange={(e) => {
              setJsonText(e.target.value);
              if (error) setError(null);
            }}
            placeholder='{"subjects": [{"title": "Python", "lessons": [{"title": "Loops", "video_url": "https://..."}]}]}'
            aria-label="Paste backup JSON"
            className="w-full rounded-xl p-3 font-mono text-xs outline-none"
            style={{
              backgroundColor: "var(--surface-card-solid)",
              color: "var(--text-primary)",
              border: "1px solid var(--surface-border)",
            }}
          />

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl px-4 text-sm font-medium"
              style={{
                backgroundColor: "var(--surface-card-solid)",
                color: "var(--text-primary)",
                border: "1px solid var(--surface-border)",
              }}
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={importing || !jsonText.trim()}
              className="min-h-[44px] rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-on-accent)",
              }}
            >
              {importing ? "Importing..." : "Import into tracker"}
            </button>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-xl px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger-text)",
            }}
          >
            {error}
          </p>
        ) : null}

        {success ? (
          <p
            role="status"
            className="mt-3 rounded-xl px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: "var(--success-soft)",
              color: "var(--success)",
            }}
          >
            {success}
          </p>
        ) : null}
      </div>
    </div>
  );
}
