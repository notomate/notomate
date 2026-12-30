import { useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import { Loader } from "lucide-react"
import SettingsCard from "@/components/settings/SettingsCard"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { SelectField } from "@/components/ui/select-field"
import { invalidateNoteLists } from "@/lib/note-lists"
import { useWorkspaceImportStore } from "@/stores/workspace-import"

/** Creates notes from an exported workspace, a zip of Markdown files or one such file. */
const ImportSection = ({ workspaceId }: { workspaceId: string }) => {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const inputRef = useRef<HTMLInputElement>(null)
    const [visibility, setVisibility] = useState<"private" | "workspace">("private")
    const state = useWorkspaceImportStore((s) => s.imports[workspaceId])
    const start = useWorkspaceImportStore((s) => s.start)
    const busy = state?.step === "uploading" || state?.step === "importing"

    const handleFile = async (file: File | undefined) => {
        if (!file) return
        await start(workspaceId, file, visibility)
        await Promise.all([
            invalidateNoteLists(queryClient),
            queryClient.invalidateQueries({ queryKey: ["views", workspaceId] }),
            queryClient.invalidateQueries({ queryKey: ["files", workspaceId] }),
        ])
    }

    return (
        <SettingsCard title={t("import.title")} description={t("import.description")}>
            <div className="flex flex-wrap items-center gap-3">
                <SelectField
                    value={visibility}
                    onChange={(value) => setVisibility(value as "private" | "workspace")}
                    aria-label={t("import.visibility")}
                    className="h-10 rounded-xl text-sm sm:w-72"
                    options={[
                        { value: "private", label: t("import.private") },
                        { value: "workspace", label: t("import.workspace") },
                    ]}
                />
                <input
                    ref={inputRef}
                    type="file"
                    accept=".zip,.md,.markdown"
                    className="hidden"
                    aria-label={t("import.choose")}
                    onChange={(e) => {
                        void handleFile(e.target.files?.[0])
                        // The same file can be chosen again.
                        e.target.value = ""
                    }}
                />
                <Button variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
                    {t("import.choose")}
                </Button>
            </div>

            {state && (
                <div role="status" className="flex flex-col gap-2 text-sm min-w-0">
                    {state.step === "uploading" && (
                        <>
                            <p className="break-words">{t("import.uploading", { name: state.name, percent: state.percent })}</p>
                            <Progress value={state.percent} aria-label={state.name} />
                        </>
                    )}
                    {state.step === "importing" && (
                        <p className="flex items-center gap-2 min-w-0">
                            <Loader size={16} className="animate-spin shrink-0" />
                            <span className="min-w-0 break-words">{t("import.importing", { name: state.name })}</span>
                        </p>
                    )}
                    {state.step === "failed" && (
                        <p className="text-red-600 dark:text-red-400">{t(`import.errors.${state.error}`)}</p>
                    )}
                    {state.step === "done" && (
                        <>
                            <p>
                                {t("import.done", { notes: state.result.notes, files: state.result.files, views: state.result.views })}{" "}
                                <Link to={`/workspaces/${workspaceId}`} className="text-primary underline-offset-4 hover:underline">
                                    {t("import.viewNotes")}
                                </Link>
                            </p>
                            {state.result.problems.length > 0 && (
                                <details>
                                    <summary className="cursor-pointer">{t("import.problems", { total: state.result.problems.length })}</summary>
                                    <ul className="mt-2 max-h-60 overflow-y-auto list-disc ps-5 text-muted-foreground break-words">
                                        {state.result.problems.map((problem, i) => <li key={i}>{problem}</li>)}
                                    </ul>
                                </details>
                            )}
                        </>
                    )}
                </div>
            )}
        </SettingsCard>
    )
}

export default ImportSection
