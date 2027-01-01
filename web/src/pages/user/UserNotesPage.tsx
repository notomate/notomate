import { useQuery } from "@tanstack/react-query"
import { isAxiosError } from "axios"
import { useTranslation } from "react-i18next"
import { useParams } from "react-router-dom"
import { getUserProfile } from "@/api/userProfile"
import Loader from "@/components/loader/Loader"
import LoadError from "@/components/loaderror/LoadError"
import useDocumentTitle from "@/hooks/use-document-title"
import UserNotesView from "./UserNotesView"

/** One user's notes, to anyone; each viewer finds those they may see. */
const UserNotesPage = () => {
    const { t } = useTranslation()
    const userId = useParams().userId!
    const { data: user, error, refetch } = useQuery({
        queryKey: ["user-profile", userId],
        queryFn: () => getUserProfile(userId),
        retry: false,
    })
    useDocumentTitle(user?.name)

    if (user) return <UserNotesView key={userId} user={user} />
    if (!error) return <Loader />
    const notFound = isAxiosError(error) && error.response?.status === 404
    return (
        <div className="flex items-center justify-center h-full bg-neutral-50 dark:bg-neutral-950">
            {notFound
                ? <LoadError message={t("pages.userNotes.notFound")} />
                : <LoadError onRetry={() => refetch()} />}
        </div>
    )
}

export default UserNotesPage
