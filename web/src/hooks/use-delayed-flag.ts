import { useEffect, useState } from "react"

/** True once `flag` has stayed true for `delayMs`; false again right away. */
export default function useDelayedFlag(flag: boolean, delayMs: number) {
    const [elapsed, setElapsed] = useState(false)

    useEffect(() => {
        if (!flag) return
        const timer = setTimeout(() => setElapsed(true), delayMs)
        return () => {
            clearTimeout(timer)
            setElapsed(false)
        }
    }, [flag, delayMs])

    return flag && elapsed
}
