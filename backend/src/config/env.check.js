const problems = [];

const read = (name) => process.env[name]?.trim() ?? "";

const requireVar = (name, hint = "") => {
    if (!read(name)) problems.push(`${name} is missing${hint ? ` (${hint})` : ""}`);
};

const isProduction = read("NODE_ENV") === "production";

requireVar("MONGODB_URI", "your Atlas connection string");
requireVar("CLOUDINARY_CLOUD_NAME");
requireVar("CLOUDINARY_API_KEY");
requireVar("CLOUDINARY_API_SECRET");
requireVar("GEMINI_API_KEY", "used for embeddings");

if (!read("LLM_API_KEY") && !read("OPENROUTER_API_KEY")) {
    problems.push("OPENROUTER_API_KEY (or LLM_API_KEY) is missing");
}

if (read("JWT_SECRET").length < 32) {
    problems.push(
        "JWT_SECRET must be at least 32 characters. Generate one with: " +
            `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    );
}

const origins = (read("CLIENT_URLS") || read("CLIENT_URL"))
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

if (origins.length === 0) {
    problems.push("CLIENT_URL is missing (the address of your frontend, e.g. http://localhost:5173)");
}

for (const origin of origins) {
    try {
        if (new URL(origin).origin !== origin) throw new Error("not an origin");
    } catch {
        problems.push(`"${origin}" in CLIENT_URL(S) must be just an origin, like https://example.com (no path)`);
        continue;
    }
    if (isProduction && !origin.startsWith("https://") && !origin.includes("localhost")) {
        problems.push(`"${origin}" in CLIENT_URL(S) must use https in production`);
    }
}

const hops = read("TRUST_PROXY");
if (hops && !/^\d+$/.test(hops)) {
    problems.push("TRUST_PROXY must be a whole number, such as 1");
}

if (problems.length > 0) {
    console.error("\nCannot start: the environment is not set up correctly:\n");
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("\nFix these in backend/.env (see .env.example) and start again.\n");
    process.exit(1);
}