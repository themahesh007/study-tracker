import type { Lesson, Subject, Track } from "@/lib/types";
import {
  MAX_LESSON_TITLE,
  MAX_TOPIC_TITLE,
  validateTitle,
  validateVideoUrl,
} from "@/lib/validation";

export const MAX_BACKUP_BYTES = 1_000_000;
const MAX_IMPORT_TOPICS = 100;
const MAX_IMPORT_LESSONS_PER_TOPIC = 200;
const MAX_IMPORT_LOG_DATES = 3650;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface BackupLesson {
  title: string;
  video_url: string | null;
  notes: string | null;
  position: number;
  done: boolean;
  done_at: string | null;
}

export interface BackupSubject {
  title: string;
  group_label: string | null;
  position: number;
  lessons: BackupLesson[];
}

export interface BackupStudyLog {
  studied_on: string;
  action: "completed" | "reviewed" | "watched";
}

export interface StudyTrackerBackup {
  version: 1;
  exported_at: string;
  track_title: string;
  subjects: BackupSubject[];
  study_log: BackupStudyLog[];
}

export function buildBackupPayload(
  track: Track,
  subjects: Subject[],
  lessons: Lesson[],
  studiedDates: string[]
): StudyTrackerBackup {
  const lessonsBySubject = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    const list = lessonsBySubject.get(lesson.subject_id) ?? [];
    list.push(lesson);
    lessonsBySubject.set(lesson.subject_id, list);
  }

  const orderedSubjects = [...subjects].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)
  );

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    track_title: track.title,
    subjects: orderedSubjects.map((s, sIdx) => {
      const sLessons = [...(lessonsBySubject.get(s.id) ?? [])].sort(
        (a, b) =>
          a.position - b.position || a.created_at.localeCompare(b.created_at)
      );
      return {
        title: s.title,
        group_label: s.group_label,
        position: sIdx,
        lessons: sLessons.map((l, lIdx) => ({
          title: l.title,
          video_url: l.video_url,
          notes: l.notes,
          position: lIdx,
          done: l.done,
          done_at: l.done_at,
        })),
      };
    }),
    study_log: Array.from(new Set(studiedDates))
      .filter((d) => DATE_RE.test(d))
      .map((studied_on) => ({ studied_on, action: "completed" as const })),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

/**
 * Parses and strictly validates a JSON backup string.
 * Supports Study Tracker v1 exports AND common old HTML prototype shapes
 * (e.g. { topics: [...] } or a top-level array of topic/subject objects).
 */
export function parseBackupJson(raw: string): {
  data: StudyTrackerBackup | null;
  error: string | null;
} {
  if (!raw.trim()) {
    return { data: null, error: "JSON input is empty." };
  }

  if (raw.length > MAX_BACKUP_BYTES) {
    return {
      data: null,
      error: "Backup file is too large (max 1 MB).",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { data: null, error: "Invalid JSON syntax. Please check the file." };
  }

  const root = asRecord(parsed);
  let rawSubjects: unknown[] | null = null;
  let trackTitle = "My Study Tracker";
  let rawStudyLog: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawSubjects = parsed;
  } else if (root) {
    if (typeof root.track_title === "string" && root.track_title.trim()) {
      trackTitle = root.track_title.trim().slice(0, MAX_TOPIC_TITLE);
    }

    if (Array.isArray(root.subjects)) {
      rawSubjects = root.subjects;
    } else if (Array.isArray(root.topics)) {
      rawSubjects = root.topics;
    }

    if (Array.isArray(root.study_log)) {
      rawStudyLog = root.study_log;
    } else if (Array.isArray(root.studiedDates)) {
      rawStudyLog = root.studiedDates;
    }
  }

  if (!rawSubjects) {
    return {
      data: null,
      error:
        "Could not find a subjects or topics array in this JSON backup.",
    };
  }

  if (rawSubjects.length > MAX_IMPORT_TOPICS) {
    return {
      data: null,
      error: `Too many topics (max ${MAX_IMPORT_TOPICS} per import).`,
    };
  }

  const subjects: BackupSubject[] = [];

  for (let i = 0; i < rawSubjects.length; i++) {
    const rec = asRecord(rawSubjects[i]);
    if (!rec) {
      return { data: null, error: `Topic #${i + 1} is not a valid object.` };
    }

    const rawTitle =
      typeof rec.title === "string"
        ? rec.title
        : typeof rec.name === "string"
        ? rec.name
        : "";
    const titleCheck = validateTitle(rawTitle, MAX_TOPIC_TITLE);
    if (titleCheck.error) {
      return { data: null, error: `Topic #${i + 1}: ${titleCheck.error}` };
    }

    const rawGroupLabel =
      typeof rec.group_label === "string" && rec.group_label.trim()
        ? rec.group_label.trim().slice(0, 80)
        : null;

    const rawLessons = Array.isArray(rec.lessons)
      ? rec.lessons
      : Array.isArray(rec.items)
      ? rec.items
      : [];

    if (rawLessons.length > MAX_IMPORT_LESSONS_PER_TOPIC) {
      return {
        data: null,
        error: `Topic "${titleCheck.value}" has too many lessons (max ${MAX_IMPORT_LESSONS_PER_TOPIC}).`,
      };
    }

    const lessons: BackupLesson[] = [];
    for (let j = 0; j < rawLessons.length; j++) {
      const lRec = asRecord(rawLessons[j]);
      if (!lRec) {
        return {
          data: null,
          error: `Lesson #${j + 1} in "${titleCheck.value}" is not valid.`,
        };
      }

      const rawLessonTitle =
        typeof lRec.title === "string"
          ? lRec.title
          : typeof lRec.name === "string"
          ? lRec.name
          : "";
      const lTitleCheck = validateTitle(rawLessonTitle, MAX_LESSON_TITLE);
      if (lTitleCheck.error) {
        return {
          data: null,
          error: `Lesson #${j + 1} in "${titleCheck.value}": ${lTitleCheck.error}`,
        };
      }

      const rawUrl =
        typeof lRec.video_url === "string"
          ? lRec.video_url
          : typeof lRec.url === "string"
          ? lRec.url
          : typeof lRec.link === "string"
          ? lRec.link
          : typeof lRec.videoUrl === "string"
          ? lRec.videoUrl
          : "";
      const urlCheck = validateVideoUrl(rawUrl);
      if (urlCheck.error) {
        return {
          data: null,
          error: `Lesson "${lTitleCheck.value}" link: ${urlCheck.error}`,
        };
      }

      const done = Boolean(lRec.done ?? lRec.completed ?? false);
      const doneAt =
        done && typeof lRec.done_at === "string" ? lRec.done_at : done ? new Date().toISOString() : null;
      const notes =
        typeof lRec.notes === "string" && lRec.notes.trim()
          ? lRec.notes.trim().slice(0, 2000)
          : null;

      lessons.push({
        title: lTitleCheck.value,
        video_url: urlCheck.value,
        notes,
        position: j,
        done,
        done_at: doneAt,
      });
    }

    subjects.push({
      title: titleCheck.value,
      group_label: rawGroupLabel,
      position: i,
      lessons,
    });
  }

  const studyLog: BackupStudyLog[] = [];
  const seenDates = new Set<string>();
  for (const item of rawStudyLog.slice(0, MAX_IMPORT_LOG_DATES)) {
    if (typeof item === "string" && DATE_RE.test(item) && !seenDates.has(item)) {
      seenDates.add(item);
      studyLog.push({ studied_on: item, action: "completed" });
    } else {
      const entry = asRecord(item);
      if (
        entry &&
        typeof entry.studied_on === "string" &&
        DATE_RE.test(entry.studied_on) &&
        !seenDates.has(entry.studied_on)
      ) {
        seenDates.add(entry.studied_on);
        const action =
          entry.action === "reviewed" || entry.action === "watched"
            ? entry.action
            : "completed";
        studyLog.push({ studied_on: entry.studied_on, action });
      }
    }
  }

  return {
    data: {
      version: 1,
      exported_at: new Date().toISOString(),
      track_title: trackTitle,
      subjects,
      study_log: studyLog,
    },
    error: null,
  };
}
