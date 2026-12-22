export interface Track {
  id: string;
  user_id: string;
  title: string;
  mode: "career" | "college";
  template_id: string | null;
  position: number;
  created_at: string;
}

export interface Subject {
  id: string;
  track_id: string;
  user_id: string;
  title: string;
  group_label: string | null;
  position: number;
  created_at: string;
}

export interface Lesson {
  id: string;
  subject_id: string;
  user_id: string;
  title: string;
  video_url: string | null;
  duration_seconds: number | null;
  last_position_seconds: number;
  notes: string | null;
  position: number;
  done: boolean;
  done_at: string | null;
  created_at: string;
}

export interface StudyLogEntry {
  id: string;
  user_id: string;
  lesson_id: string | null;
  studied_on: string;
  action: "completed" | "reviewed" | "watched";
  created_at: string;
}
