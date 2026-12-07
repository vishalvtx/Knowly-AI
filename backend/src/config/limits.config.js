const MINUTE = 60 * 1000;

const intFromEnv = (name, fallback) => {
    const value = Number.parseInt(process.env[name], 10);
    return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const LIMITS = {
    // Per IP, every /api request: a flood guard, deliberately generous
    api: { windowMs: 5 * MINUTE, limit: 600 },
    // Per IP, counts failed sign-ins only
    login: { windowMs: 15 * MINUTE, limit: 10 },
    // Per IP, counts every attempt
    register: { windowMs: 60 * MINUTE, limit: 5 },
    // Per user
    upload: { windowMs: 60 * MINUTE, limit: 6 },
    chatBurst: { windowMs: MINUTE, limit: 6 },
    // Per UTC day, stored in MongoDB
    chatPerUserDaily: intFromEnv("CHAT_USER_DAILY_LIMIT", 10),
    chatGlobalDaily: intFromEnv("CHAT_GLOBAL_DAILY_LIMIT", 40),
    // Resource caps: keep the free database and the embedding quota safe
    maxDocumentsPerUser: intFromEnv("MAX_DOCUMENTS_PER_USER", 8),
    maxChunksPerDocument: intFromEnv("MAX_CHUNKS_PER_DOCUMENT", 600),
    // Background-job housekeeping
    staleAfterMs: 10 * MINUTE,
    sweepEveryMs: 5 * MINUTE,
};