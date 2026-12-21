import type { SchoolCoordinates } from "@/lib/coordinates";
import type { SchoolProgram } from "@/lib/school-programs";

export type SchoolScoreRaw = {
  id: string;
  school_id: number;
  year: number;
  obp_score: number | null;
  lgs_score: number | null;
  percentile: number | null;
  vocational_field_id?: number | null;
  program?: SchoolProgram | null;
};

export type School = {
  id: number;
  name: string;
  slug: string;
  type: string;
  district: string;
  percentile: string;
  logo: string;
  color: string;
  features: string[];
  projects: string[];
  languages: string[];
  description: string;
  images: string[];
  address: string | null;
  phone: string | null;
  website: string | null;
  isActive?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  vocationalFields?: number[];
  // Aşama 1'de eklenen yeni kolonlar
  placementType?: string;
  educationType?: string;
  boardingType?: string;
  transportationInfo?: string | null;
  schoolHoursStart?: string | null;
  schoolHoursEnd?: string | null;
  schoolHoursNote?: string | null;
  otherInfo?: string | null;
  scores?: SchoolScoreRaw[];
  institutionCode?: string | null;
  programs?: SchoolProgram[];
  coordinates?: SchoolCoordinates | null;
};
