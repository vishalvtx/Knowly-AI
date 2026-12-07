import cors from "cors";

const toOrigins = (value = "") =>
    value
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean);

const allowed = new Set(toOrigins(process.env.CLIENT_URLS || process.env.CLIENT_URL));
const reported = new Set();

export const corsMiddleware = cors({
    origin: (origin, callback) => {
        // No Origin header means it isn't a browser enforcing CORS (curl, Postman, scripts)
        if (!origin || allowed.has(origin)) return callback(null, true);

        // Say it once per origin, and never grow without limit
        if (reported.size < 100 && !reported.has(origin)) {
            reported.add(origin);
            console.warn(`[cors] blocked origin: ${origin}`);
        }
        callback(null, false);
    },
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept"],
    exposedHeaders: ["Retry-After"],
    maxAge: 600,
});