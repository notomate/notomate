import axios from 'axios';
import { Visibility } from '@/types/visibility';

export interface NoteData {
  id?: string;
  workspace_id?: string;
  parent_id?: string;
  created_at?: string;
  created_by?: string;
  created_by_id?: string;
  created_by_avatar_url?: string;
  updated_at?: string;
  updated_by?: string;
  title?: string;
  content: string;
  visibility?: Visibility;
  pinned?: boolean;
  /** When the note was archived; null or absent if it is not. */
  archived_at?: string | null;
  /** Only in list and search results. */
  comment_count?: number;
}


/** Optional list filters (sort, block types, date range); see `toFilterParams`. */
export type NoteListFilterParams = Partial<Record<'sort' | 'order' | 'types' | 'dateField' | 'from' | 'to' | 'eventFrom' | 'eventTo' | 'tasks' | 'minRating', string>>;

const applyFilterParams = (params: URLSearchParams, filters?: NoteListFilterParams) => {
  for (const [key, value] of Object.entries(filters ?? {})) {
    if (value) params.set(key, value);
  }
};

export const getPublicNotes = async (pageNum: number, pageSize: number, query = '', creatorId?: string, filters?: NoteListFilterParams) => {
  const params = new URLSearchParams({ pageSize: String(pageSize), pageNumber: String(pageNum) });
  if (query) params.set('query', query);
  if (creatorId) params.set('creatorId', creatorId);
  applyFilterParams(params, filters);
  const response = await axios.get(`/api/v1/explore/notes?${params}`);
  return response.data;
};

export const getPublicNote = async (id: string) => {
  const response = await axios.get(`/api/v1/explore/notes/${id}`);
  return response.data;
};

export const getNotes = async (workspaceId: string, pageNum: number, pageSize: number, query: string, sort?: string, parentId?: string, pinnedOnly?: boolean, creatorId?: string, filters?: NoteListFilterParams) => {
  const params = new URLSearchParams({ pageSize: String(pageSize), pageNumber: String(pageNum), query });
  if (sort) params.set('sort', sort);
  if (parentId !== undefined) params.set('parentId', parentId);
  if (pinnedOnly) params.set('pinned', 'true');
  if (creatorId) params.set('creatorId', creatorId);
  applyFilterParams(params, filters);
  const response = await axios.get(`/api/v1/workspaces/${workspaceId}/notes?${params}`, { withCredentials: true });
  return response.data;
};

export const getNote = async (workspaceId: string, noteId: string) => {
  const response = await axios.get(`/api/v1/workspaces/${workspaceId}/notes/${noteId}`, { withCredentials: true });
  return response.data;
};

export const createNote = async (workspaceId: string, data: NoteData & { reuse_blank?: boolean }) => {
  const response = await axios.post(`/api/v1/workspaces/${workspaceId}/notes`, data);
  return response.data;
};

export const updateNote = async (workspaceId: string, data: NoteData) => {
  const response = await axios.put(`/api/v1/workspaces/${workspaceId}/notes/${data.id}`, data);
  return response.data;
};

/** Moves the note to the user's trash. */
export const deleteNote = async (workspaceId: string, id: string) => {
  const response = await axios.delete(`/api/v1/workspaces/${workspaceId}/notes/${id}`);
  return response.data;
};

export interface TrashedNote {
  id: string;
  title: string;
  content: string;
  deleted_at: string;
  /** When the server deletes it for good; null if it never does. */
  purge_at: string | null;
}

/** The notes the user deleted in the workspace, last deleted first. */
export const getTrash = async (workspaceId: string): Promise<TrashedNote[]> => {
  const response = await axios.get(`/api/v1/workspaces/${workspaceId}/trash`);
  return response.data;
};

export const restoreTrashedNote = async (workspaceId: string, id: string) => {
  await axios.post(`/api/v1/workspaces/${workspaceId}/trash/${id}/restore`);
};

export const deleteTrashedNote = async (workspaceId: string, id: string) => {
  await axios.delete(`/api/v1/workspaces/${workspaceId}/trash/${id}`);
};

export const emptyTrash = async (workspaceId: string) => {
  await axios.delete(`/api/v1/workspaces/${workspaceId}/trash`);
};

/** Deletes the note only if the server also finds it blank; answers 409 otherwise. */
export const deleteBlankNote = async (workspaceId: string, id: string) => {
  await axios.delete(`/api/v1/workspaces/${workspaceId}/notes/${id}`, { params: { if_blank: true } });
};

export const updateNoteVisibility = async (workspaceId: string, id: string, visibility: Visibility) => {
  const response = await axios.patch(`/api/v1/workspaces/${workspaceId}/notes/${id}/visibility/${visibility}`);
  return response.data;
};

export const updateNotePinned = async (workspaceId: string, id: string, pinned: boolean) => {
  const response = await axios.patch(`/api/v1/workspaces/${workspaceId}/notes/${id}/pin/${pinned}`);
  return response.data;
};

/** Archived notes leave every list but the archived filter; their links keep working. */
export const updateNoteArchived = async (workspaceId: string, id: string, archived: boolean) => {
  const response = await axios.patch(`/api/v1/workspaces/${workspaceId}/notes/${id}/archive/${archived}`);
  return response.data;
};
