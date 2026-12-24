import { isAxiosError } from "axios"

/** The API's own message for a failed request, or the fallback when it sent none. */
export const requestErrorMessage = (error: unknown, fallback: string): string => {
    const data = isAxiosError<{ message?: string; error?: string }>(error) ? error.response?.data : undefined
    return data?.message || data?.error || fallback
}
