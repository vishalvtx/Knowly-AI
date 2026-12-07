import "dotenv/config";
// Must stay second: it stops the server with a clear message before anything else loads
import "./config/env.check.js";
import mongoose from "mongoose";
import app from "./app.js";
import connectDB from "./db/database.js";
import {
    recoverInterruptedDocuments,
    startStaleSweep,
} from "./services/maintenance.service.js";

const PORT = process.env.PORT || 5000;

connectDB()
    .then(async () => {
        try {
            // No job can be running yet, so anything still "processing" was left by an earlier run
            await recoverInterruptedDocuments();
        } catch (error) {
            // Never stop the server from starting because housekeeping failed
            console.error("Startup recovery failed:", error.message);
        }
        startStaleSweep();

        const server = app.listen(PORT, () => {
            console.log(`Server is running on http://localhost:${PORT}`);
        });

        server.on("connection", (socket) => {
            console.log("New connection");

            socket.on("close", () => {
                console.log("Connection closed");
            });
        });

        const shutdown = (signal) => {
            console.log(`${signal} received: shutting down`);

            // Stop taking new connections; requests already running may finish
            server.close(async () => {
                await mongoose.disconnect().catch(() => {});
                process.exit(0);
            });
            server.closeIdleConnections?.();

            // Don't wait forever for a long answer
            setTimeout(() => process.exit(1), 10_000).unref();
        };

        process.on("SIGTERM", () => shutdown("SIGTERM"));
        process.on("SIGINT", () => shutdown("SIGINT"));
    })
    .catch((error) => {
        console.error("Failed to connect to the database:", error.message);
        process.exit(1);
    });