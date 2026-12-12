export default function ServerWakeNotice({ className = "" }) {
    return (
        <p role="status" className={`text-sm text-muted ${className}`}>
            Waking up the server. The free hosting plan sleeps when idle, so the first
            request can take up to a minute.
        </p>
    );
}