export type NoteType = 'info' | 'doubt';
export type DoubtCategory = 'Resources needed' | 'Solution to problem' | 'Advice needed' | 'None';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  email: string;
  notificationSound: string;
  notificationTiming: number;
}

export interface BoardThemeTrigger {
  lastAnsweredNoteId: string;
  triggerTime: any; // Firestore Timestamp
  version: number;
}

export interface StudyCompletionTrigger {
  userId: string;
  userName: string;
  topic: string;
  durationMs: number;
  triggerTime: any; // Firestore Timestamp
}

export interface Board {
  id: string;
  name: string;
  course: string;
  subject: string;
  createdBy: string;
  createdAt: any;
  members: string[];
  themeTrigger?: BoardThemeTrigger;
  lastStudyCompletion?: StudyCompletionTrigger;
  likes?: number;
  likedBy?: Record<string, boolean>;
}

export interface Note {
  id: string;
  boardId: string;
  type: NoteType;
  category?: DoubtCategory;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: any;
  isResolved: boolean;
  links?: string[];
  pdfUrl?: string;
  likes?: number;
  likedBy?: Record<string, boolean>;
}

export interface Answer {
  id: string;
  noteId: string;
  boardId: string;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: any;
  upvotes: number;
  downvotes: number;
  voters: Record<string, number>;
}
