export const notFoundHandler = (req, res) => {
    res.status(404).json({ success: false, message: "Not found" });
};

const CLIENT_MESSAGES = {
    "entity.too.large": "The request body is too large",
    "entity.parse.failed": "The request body is not valid JSON",
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
    // The response already started (for example an answer being streamed): we can no
    // longer send JSON, so let Express close the connection
    if (res.headersSent) return next(err);

    const status = Number.isInteger(err.status) ? err.status : 500;
    const clientError = status >= 400 && status < 500;

    if (!clientError) console.error(err);

    res.status(clientError ? status : 500).json({
        success: false,
        message: clientError
            ? (CLIENT_MESSAGES[err.type] ?? "Bad request")
            : "Something went wrong",
    });
};