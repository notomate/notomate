import axios from "axios";

/** Another service people can sign in with, e.g. Google. */
export interface SignInProvider {
    id: string;
    name: string;
}

/** An account at such a service that signs the user in. */
export interface Identity {
    id: string;
    provider: string;
    provider_name: string;
    label: string;
    created_at: string;
}

export interface Identities {
    has_password: boolean;
    identities: Identity[];
}

export const listSignInProviders = async (): Promise<SignInProvider[]> => {
    const response = await axios.get("/api/v1/auth/providers");
    return response.data;
};

/** Returns the URL to send the browser to. It comes back signed in, or to /signin?error=…. */
export const startProviderSignIn = async (provider: string, next: string | null): Promise<string> => {
    const response = await axios.post(`/api/v1/auth/${provider}/start`, { next: next ?? "" });
    return response.data.url;
};

export const listIdentities = async (userId: string): Promise<Identities> => {
    const response = await axios.get(`/api/v1/users/${userId}/identities`);
    return response.data;
};

/** Returns the URL to send the browser to. It comes back to the account settings. */
export const startLinkIdentity = async (userId: string, provider: string): Promise<string> => {
    const response = await axios.post(`/api/v1/users/${userId}/identities/${provider}/start`);
    return response.data.url;
};

export const deleteIdentity = async (userId: string, identityId: string): Promise<void> => {
    await axios.delete(`/api/v1/users/${userId}/identities/${identityId}`);
};
