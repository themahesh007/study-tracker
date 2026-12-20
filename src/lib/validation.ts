export const MAX_TOPIC_TITLE = 120;
export const MAX_LESSON_TITLE = 200;
export const MAX_VIDEO_URL = 500;
export const MAX_BULK_LINES = 100;

export function validateTitle(
  raw: string,
  maxLength: number
): { value: string; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: "", error: "Title cannot be empty." };
  }
  if (trimmed.length > maxLength) {
    return {
      value: "",
      error: `Title must be ${maxLength} characters or fewer.`,
    };
  }
  return { value: trimmed, error: null };
}

export function validateVideoUrl(raw: string): {
  value: string | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, error: null };
  }
  if (trimmed.length > MAX_VIDEO_URL) {
    return {
      value: null,
      error: `URL must be ${MAX_VIDEO_URL} characters or fewer.`,
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        value: null,
        error: "Link must start with https:// or http://",
      };
    }
    return { value: parsed.toString(), error: null };
  } catch {
    return {
      value: null,
      error: "Please enter a valid URL (starting with https:// or http://).",
    };
  }
}

export interface ParsedBulkLesson {
  title: string;
  video_url: string | null;
}

export function parseBulkLessons(raw: string): {
  lessons: ParsedBulkLesson[];
  errors: string[];
} {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { lessons: [], errors: ["Enter at least one lesson line."] };
  }

  if (lines.length > MAX_BULK_LINES) {
    return {
      lessons: [],
      errors: [`You can add up to ${MAX_BULK_LINES} lessons at once.`],
    };
  }

  const lessons: ParsedBulkLesson[] = [];
  const errors: string[] = [];

  lines.forEach((line, index) => {
    const pipeIndex = line.indexOf("|");
    const rawTitle = pipeIndex === -1 ? line : line.slice(0, pipeIndex);
    const rawUrl = pipeIndex === -1 ? "" : line.slice(pipeIndex + 1);

    const titleCheck = validateTitle(rawTitle, MAX_LESSON_TITLE);
    if (titleCheck.error) {
      errors.push(`Line ${index + 1}: ${titleCheck.error}`);
      return;
    }

    const urlCheck = validateVideoUrl(rawUrl);
    if (urlCheck.error) {
      errors.push(`Line ${index + 1}: ${urlCheck.error}`);
      return;
    }

    lessons.push({
      title: titleCheck.value,
      video_url: urlCheck.value,
    });
  });

  return { lessons, errors };
}
