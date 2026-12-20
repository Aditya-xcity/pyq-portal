export type UniversityId = 'gehu' | 'geu';
export type ExamType = 'mid' | 'end';
export type ResourceType = 'pyq' | 'notes' | 'lab-manual' | 'syllabus' | 'front-page';

export interface University {
  id: UniversityId;
  name: string;
  short: string;
}

export interface PyqDocument {
  id: string;
  universityId: UniversityId;
  degree: string;
  branch: string;
  semester?: number;
  group?: string;
  subject?: string;
  courseCode?: string;
  resourceType: 'pyq';
  examType: ExamType;
  examYear?: number;
  examMonth?: number;
  examSet?: string;
  originalFilename: string;
  path: string;
  sizeBytes: number;
  sha256: string;
  alsoSeenAs?: string[];
  notes?: string[];
  status: 'published';
}

export interface Course {
  universityId: UniversityId;
  code: string;
  name: string | null;
  nameVariants: string[];
}

export interface ExternalResource {
  id: string;
  resourceType: Exclude<ResourceType, 'pyq'>;
  title: string;
  url: string | null;
  semesters?: number[];
  description?: string;
  status: 'available' | 'unavailable';
}

export interface Manifest {
  schemaVersion: 1;
  generated: string;
  universities: University[];
  courses: Course[];
  documents: PyqDocument[];
  externalResources?: ExternalResource[];
}
