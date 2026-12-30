import axios, { isAxiosError } from "axios";
import { create } from "zustand";
import { Upload } from "tus-js-client";

export type ImportError = "not_archive" | "no_notes" | "too_large" | "failed";

export interface ImportResult {
  notes: number;
  files: number;
  views: number;
  /** What was left out, each starting with its path. */
  problems: string[];
}

export type ImportState =
  | { step: "uploading"; name: string; percent: number }
  | { step: "importing"; name: string }
  | { step: "done"; name: string; result: ImportResult }
  | { step: "failed"; name: string; error: ImportError };

type StatusResponse = ImportResult & { status: "running" | "done" | "failed"; error?: ImportError };

interface WorkspaceImportStore {
  /** The current or last import of each workspace; kept while moving between pages. */
  imports: Record<string, ImportState>;
  start: (workspaceId: string, file: File, visibility: "private" | "workspace") => Promise<void>;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Uploads the file and returns the id of the import the API started with it. */
const upload = (workspaceId: string, file: File, visibility: string, onProgress: (percent: number) => void) =>
  new Promise<string>((resolve, reject) => {
    new Upload(file, {
      endpoint: "/api/v1/uploads/",
      chunkSize: 8 * 1024 * 1024,
      retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
      metadata: { workspaceId, filename: file.name, filetype: file.type, purpose: "import", visibility },
      storeFingerprintForResuming: false,
      onProgress: (sent, total) => onProgress(total ? Math.floor((sent * 100) / total) : 0),
      onSuccess: ({ lastResponse }) => {
        const id = lastResponse.getHeader("Notomate-Import-Id");
        if (id) resolve(id);
        else reject(new Error("Upload finished without an import"));
      },
      onError: reject,
    }).start();
  });

/** Asks for the outcome until there is one. */
const finished = async (workspaceId: string, id: string): Promise<StatusResponse> => {
  for (let delay = 300; ; delay = Math.min(delay * 1.5, 3000)) {
    await wait(delay);
    try {
      const { data } = await axios.get<StatusResponse>(`/api/v1/workspaces/${workspaceId}/imports/${id}`);
      if (data.status !== "running") return data;
    } catch (error) {
      // The connection may come back; an answer such as 404 is final.
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (status && status < 500) throw error;
    }
  }
};

export const useWorkspaceImportStore = create<WorkspaceImportStore>((set) => ({
  imports: {},
  start: async (workspaceId, file, visibility) => {
    const { name } = file;
    const update = (state: ImportState) => set((s) => ({ imports: { ...s.imports, [workspaceId]: state } }));
    update({ step: "uploading", name, percent: 0 });
    try {
      const id = await upload(workspaceId, file, visibility, (percent) => update({ step: "uploading", name, percent }));
      update({ step: "importing", name });
      const { status, error, notes, files, views, problems } = await finished(workspaceId, id);
      if (status === "done") update({ step: "done", name, result: { notes, files, views, problems } });
      else update({ step: "failed", name, error: error ?? "failed" });
    } catch (error) {
      console.error("Import failed", error);
      update({ step: "failed", name, error: "failed" });
    }
  },
}));
