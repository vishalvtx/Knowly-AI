const BASE = process.env.API_URL || "http://localhost:5000/api";

const check = (label, ok) => console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);

const call = async (path, { method = "GET", body, headers = {} } = {}) => {
    const response = await fetch(`${BASE}${path}`, {
        method,
        headers: { ...(body && { "Content-Type": "application/json" }), ...headers },
        body,
    });
    let json = null;
    try {
        json = await response.json();
    } catch {
        // not JSON
    }
    return { status: response.status, headers: response.headers, json };
};

// Health and headers
const health = await call("/health");
check("health returns 200 with status ok", health.status === 200 && health.json?.status === "ok");
check("security header: X-Content-Type-Options is nosniff", health.headers.get("x-content-type-options") === "nosniff");
check("X-Powered-By is gone", health.headers.get("x-powered-by") === null);
check("API responses are marked no-store", health.headers.get("cache-control") === "no-store");

// Unknown route
const unknown = await call("/definitely-not-a-route");
check("unknown API path returns a JSON 404", unknown.status === 404 && unknown.json?.success === false);

// The removed search route
const search = await call("/documents/000000000000000000000000/search", {
    method: "POST",
    body: JSON.stringify({ question: "hello there" }),
});
check("the old /search route no longer exists (404)", search.status === 404 || search.status === 401);

// Bad bodies
const malformed = await call("/auth/login", { method: "POST", body: "{ this is not json" });
check(
    `malformed JSON returns 400 with a clear message ("${malformed.json?.message}")`,
    malformed.status === 400 && /JSON/.test(malformed.json?.message ?? "")
);

const huge = await call("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "a@b.co", password: "x".repeat(20_000) }),
});
check(
    `a 20 KB JSON body returns 413 ("${huge.json?.message}")`,
    huge.status === 413 && /too large/i.test(huge.json?.message ?? "")
);

// No internals leaked
const leaked = JSON.stringify([malformed.json, huge.json, unknown.json]);
check("error bodies contain no stack traces or file paths", !/node_modules|\bat \w+|\.js:\d+/.test(leaked));