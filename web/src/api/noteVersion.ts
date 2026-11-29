import axios from 'axios';

/** A past state of a note; see api/internal/noteversion. */
export interface NoteVersionData {
  id: string;
  note_id: string;
  title: string;
  /** TipTap JSON; only set when one version is fetched. */
  content?: string;
  /** When the version was taken. */
  created_at: string;
  /** When this state was last edited, and by whom. */
  edited_at: string;
  created_by_id: string;
  created_by: string;
  created_by_avatar_url: string;
}

const base = (workspaceId: string, noteId: string) =>
  `/api/v1/workspaces/${workspaceId}/notes/${noteId}/versions`;

/** Newest first, without content. Page with `before` = created_at of the last item. */
export const listNoteVersions = async (workspaceId: string, noteId: string, before?: string, limit = 50) => {
  const response = await axios.get(base(workspaceId, noteId), {
    params: { before: before || undefined, limit },
    withCredentials: true,
  });
  return response.data as NoteVersionData[];
};

export const getNoteVersion = async (workspaceId: string, noteId: string, versionId: string) => {
  const response = await axios.get(`${base(workspaceId, noteId)}/${versionId}`, { withCredentials: true });
  return response.data as NoteVersionData;
};

/** Saves the note's current state as a version and returns the one to write into the room. */
export const restoreNoteVersion = async (workspaceId: string, noteId: string, versionId: string) => {
  const response = await axios.post(`${base(workspaceId, noteId)}/${versionId}/restore`);
  return response.data as NoteVersionData;
};
