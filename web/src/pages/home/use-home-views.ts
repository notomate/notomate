import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { getHomeViews, updateHomeViews, type HomeView } from "@/api/home"
import { toast } from "@/stores/toast"

/** The user's saved filters; undefined until loaded. */
export const useHomeViews = (userId: string) => {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const queryKey = ["home-views", userId]

    const { data: views } = useQuery({ queryKey, queryFn: getHomeViews, enabled: !!userId })
    const { mutate: save } = useMutation({
        mutationFn: updateHomeViews,
        // Shown at once, and put back if saving fails.
        onMutate: async (views: HomeView[]) => {
            await queryClient.cancelQueries({ queryKey })
            const previous = queryClient.getQueryData<HomeView[]>(queryKey)
            queryClient.setQueryData(queryKey, views)
            return previous
        },
        onError: (_error, _views, previous) => {
            queryClient.setQueryData(queryKey, previous)
            toast.error(t("messages.settingsUpdateFailed"))
        },
    })

    return { views, save }
}
