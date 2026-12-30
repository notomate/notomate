import type { TFunction } from "i18next"

/** The text for the reason the server put in ?error= when it sent the browser back. */
export const providerErrorMessage = (t: TFunction, reason: string): string => {
    switch (reason) {
        case "cancelled": return t("signInProviders.errors.cancelled")
        case "expired": return t("signInProviders.errors.expired")
        case "disabled": return t("messages.accountDisabled")
        case "signup_disabled": return t("signInProviders.errors.signUpDisabled")
        case "owner_first": return t("signInProviders.errors.ownerFirst")
        case "no_email": return t("signInProviders.errors.noEmail")
        case "email_taken": return t("signInProviders.errors.emailTaken")
        case "linked_to_other": return t("signInProviders.errors.linkedToOther")
        default: return t("signInProviders.errors.failed")
    }
}
