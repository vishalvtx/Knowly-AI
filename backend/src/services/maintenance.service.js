import Document from "../models/document.model.js";
import Chunk from "../models/chunk.model.js";
import { deletePdf } from "./storage.service.js";
import { LIMITS } from "../config/limits.config.js";

const RESTART_MESSAGE =
    "The server restarted while this file was being processed. Please upload it again.";
const TIMEOUT_MESSAGE =
    "Processing took too long and was stopped. Please upload the file again.";

const logError = (label) => (error) =>
    console.error(`[maintenance] ${label}:`, error.message);

// Fails every document matching `filter` that is still "processing", then cleans up after it.
// Each one is flipped with a conditional update, so a document that finished a moment ago
// is left alone, and so is one a second sweep already handled.
const failProcessingDocuments = async (filter, message) => {
    const candidates = await Document.find({ ...filter, status: "processing" })
        .select("_id")
        .lean();

    let failed = 0;

    for (const { _id } of candidates) {
        const doc = await Document.findOneAndUpdate(
            { _id, status: "processing" },
            { status: "failed", errorMessage: message },
            { returnDocument: "after" }
        )
            .select("publicId")
            .lean();

        if (!doc) continue; // it finished (or was removed) in the meantime
        failed += 1;

        // The user already sees "failed", so cleanup is best effort
        await Chunk.deleteMany({ document: _id }).catch(logError("could not delete chunks"));
        if (doc.publicId) {
            await deletePdf(doc.publicId).catch(logError("could not delete file"));
        }
    }

    return failed;
};

// At startup no job can be running yet, so anything still "processing" was abandoned.
// `filter` exists so tests can limit the effect to their own documents.
export const recoverInterruptedDocuments = async (filter = {}) => {
    const count = await failProcessingDocuments(filter, RESTART_MESSAGE);
    if (count > 0) console.log(`[maintenance] recovered ${count} interrupted document(s)`);
    return count;
};

// For jobs that are still "alive" but have been running far too long
export const failStaleDocuments = async (filter = {}) => {
    const cutoff = new Date(Date.now() - LIMITS.staleAfterMs);
    return failProcessingDocuments({ ...filter, createdAt: { $lt: cutoff } }, TIMEOUT_MESSAGE);
};

export const startStaleSweep = () => {
    const timer = setInterval(async () => {
        try {
            const count = await failStaleDocuments();
            if (count > 0) console.log(`[maintenance] stopped ${count} stuck document(s)`);
        } catch (error) {
            console.error("[maintenance] sweep failed:", error.message);
        }
    }, LIMITS.sweepEveryMs);

    // Don't keep the process alive just for this timer
    timer.unref();
    return timer;
};