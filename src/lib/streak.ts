export interface DayActivity {
  date: string;
  dayLetter: string;
  dayNumber: number;
  fullLabel: string;
  studied: boolean;
  isToday: boolean;
}

export function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(base: Date, delta: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + delta);
  return next;
}

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

export function computeLast7Days(
  studiedDates: Iterable<string>,
  today = new Date()
): DayActivity[] {
  const dateSet = new Set(studiedDates);
  const todayStr = getLocalDateString(today);
  const days: DayActivity[] = [];

  for (let offset = -6; offset <= 0; offset++) {
    const d = addDays(today, offset);
    const dateStr = getLocalDateString(d);
    const studied = dateSet.has(dateStr);
    const formatted = d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

    days.push({
      date: dateStr,
      dayLetter: WEEKDAY_SHORT[d.getDay()],
      dayNumber: d.getDate(),
      fullLabel: `${formatted} — ${studied ? "studied" : "not studied"}`,
      studied,
      isToday: dateStr === todayStr,
    });
  }

  return days;
}

export function computeStreak(
  studiedDates: Iterable<string>,
  today = new Date()
): number {
  const dateSet = new Set(studiedDates);
  if (dateSet.size === 0) return 0;

  const todayStr = getLocalDateString(today);
  const yesterdayStr = getLocalDateString(addDays(today, -1));

  let cursorOffset: number;
  if (dateSet.has(todayStr)) {
    cursorOffset = 0;
  } else if (dateSet.has(yesterdayStr)) {
    cursorOffset = -1;
  } else {
    return 0;
  }

  let streak = 0;
  while (dateSet.has(getLocalDateString(addDays(today, cursorOffset)))) {
    streak += 1;
    cursorOffset -= 1;
  }

  return streak;
}
