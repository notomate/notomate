/**
 * Copies text to the clipboard. Browsers offer navigator.clipboard only on
 * HTTPS and localhost, so an instance served over plain HTTP uses the older
 * copy command. Rejects when neither works.
 */
export const copyText = async (text: string): Promise<void> => {
    if (navigator.clipboard) {
        await navigator.clipboard.writeText(text)
        return
    }

    const previousFocus = document.activeElement
    const area = document.createElement("textarea")
    area.value = text
    area.readOnly = true
    area.style.position = "fixed"
    area.style.opacity = "0"
    // An open dialog keeps focus inside itself, so the field has to be in it.
    const host = previousFocus?.closest("[role=dialog]") ?? document.body
    host.appendChild(area)
    area.select()
    const copied = document.execCommand("copy")
    area.remove()
    if (previousFocus instanceof HTMLElement) previousFocus.focus()
    if (!copied) throw new Error("Copy failed")
}
