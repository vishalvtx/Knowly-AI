import axios from "axios";

const api = axios.create({
    baseURL: `${import.meta.env.VITE_API_URL}/api`,
});

const RETRY_DELAYS_MS = [2000, 4000, 8000];

// No response at all, or a gateway error: typical while a sleeping server starts
const looksLikeWaking = (error) =>
    !error.response || [502, 503, 504].includes(error.response.status);

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const config = error.config;

        if (config && config.method === "get" && looksLikeWaking(error)) {
            const attempt = config.retryCount ?? 0;
            if (attempt < RETRY_DELAYS_MS.length) {
                config.retryCount = attempt + 1;
                await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
                return api(config);
            }
        }

        // Only treat 401 as "session expired" if we actually had a token.
        // A wrong password on the login form also returns 401, and that
        // shouldn't trigger a logout.
        if (error.response?.status === 401 && localStorage.getItem("token")) {
            localStorage.removeItem("token");
            window.dispatchEvent(new Event("auth:logout"));
        }
        return Promise.reject(error);
    }
);

export default api;