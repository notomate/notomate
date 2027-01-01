import axios from 'axios';
import type { Visibility } from '@/types/visibility';
import { NoteData, type NoteListFilterParams } from '@/api/note';

export interface NoteLocation {
  source: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

/** A calendar block's days (YYYY-MM-DD) and, unless it lasts all day, times (HH:MM). */
export interface NoteEvent {
  date: string;
  /** The last day; the same as `date` for a single day. */
  end_date: string;
  start_time?: string;
  end_time?: string;
  title: string;
}

export interface SearchNote extends NoteData {
  tags: string[];
  locations: NoteLocation[];
  events: NoteEvent[];
}

export interface SearchNotesResult {
  notes: SearchNote[];
  /** Notes not indexed yet: recent edits may be missing from keyword/tag/location results. */
  pending: number;
}

export interface SearchNotesParams {
  query?: string;
  tags?: string[];
  tagMode?: 'all' | 'any';
  /** [minLng, minLat, maxLng, maxLat]; minLng > maxLng crosses the antimeridian. */
  bbox?: [number, number, number, number];
  creatorId?: string;
  /** Only pinned notes. */
  pinned?: boolean;
  /** Only archived notes; they are left out otherwise. */
  archived?: boolean;
  /** Only notes with this visibility. */
  visibility?: Visibility;
  /** Sort, block types and date range, as for the note list endpoints. */
  filters?: NoteListFilterParams;
  pageNumber: number;
  pageSize: number;
}

/** The query the note search endpoints share. */
export const searchParams = (p: SearchNotesParams) => {
  const params = new URLSearchParams({ pageSize: String(p.pageSize), pageNumber: String(p.pageNumber) });
  if (p.query) params.set('q', p.query);
  if (p.tags?.length) params.set('tags', p.tags.join(','));
  if (p.tagMode) params.set('tagMode', p.tagMode);
  if (p.bbox) params.set('bbox', p.bbox.join(','));
  if (p.creatorId) params.set('creatorId', p.creatorId);
  if (p.pinned) params.set('pinned', 'true');
  if (p.archived) params.set('archived', 'true');
  if (p.visibility) params.set('visibility', p.visibility);
  for (const [key, value] of Object.entries(p.filters ?? {})) {
    if (value) params.set(key, value);
  }
  return params;
};

export const searchNotes = async (workspaceId: string, p: SearchNotesParams): Promise<SearchNotesResult> => {
  const response = await axios.get(`/api/v1/workspaces/${workspaceId}/search?${searchParams(p)}`, { withCredentials: true });
  return response.data;
};

/** Every workspace the user belongs to, or just `workspaceId`, for the home page. */
export const searchHome = async ({ workspaceId, ...p }: SearchNotesParams & { workspaceId?: string }): Promise<SearchNotesResult> => {
  const params = searchParams(p);
  if (workspaceId) params.set('workspaceId', workspaceId);
  const response = await axios.get(`/api/v1/home/search?${params}`, { withCredentials: true });
  return response.data;
};

export type PublicSearchParams = Omit<SearchNotesParams, 'pinned' | 'archived'>;

/** Public root notes of every workspace, for Explore; `pending` is always 0. */
export const searchPublicNotes = async (p: PublicSearchParams): Promise<SearchNotesResult> => {
  const response = await axios.get(`/api/v1/explore/search?${searchParams(p)}`);
  return response.data;
};

export interface TagCount {
  tag: string;
  count: number;
}

export const getSearchTags = async (workspaceId: string, prefix = '', limit = 200): Promise<TagCount[]> => {
  const params = new URLSearchParams({ limit: String(limit) });
  if (prefix) params.set('prefix', prefix);
  const response = await axios.get(`/api/v1/workspaces/${workspaceId}/search/tags?${params}`, { withCredentials: true });
  return response.data;
};
