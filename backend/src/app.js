import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import authRoutes from "./routes/auth.routes.js";
import documentRoutes from "./routes/document.routes.js";
import usageRoutes from "./routes/usage.routes.js";
import { corsMiddleware } from "./config/cors.config.js";
import { apiLimiter } from "./middleware/limits.middleware.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";

const app = express();

// Behind a proxy (Render), every request looks like it comes from the proxy's IP unless
// Express is told how many proxy hops to trust. Set TRUST_PROXY=1 there, and leave it
// empty locally, where trusting a proxy would let visitors fake their IP.
const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY, 10);
if (trustProxyHops > 0) {
    app.set("trust proxy", trustProxyHops);
} else if (process.env.NODE_ENV === "production") {
    console.warn(
        "TRUST_PROXY is not set: behind a proxy, all visitors would share one rate limit."
    );
}

// Security headers first, so even errors and 429s carry them
app.use(helmet());

// CORS before the limiter: a 429 without CORS headers looks like a network error in the browser
app.use(corsMiddleware);
app.use("/api", apiLimiter);

// Private data must never be stored by a cache along the way
app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

// Our largest JSON body is a 500-character question; everything else is smaller
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (req, res) => {
    const databaseReady = mongoose.connection.readyState === 1;

    res.status(databaseReady ? 200 : 503).json({
        status: databaseReady ? "ok" : "unavailable",
        database: databaseReady ? "connected" : "disconnected",
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/usage", usageRoutes);

app.use("/api", notFoundHandler);
app.use(errorHandler);

export default app;