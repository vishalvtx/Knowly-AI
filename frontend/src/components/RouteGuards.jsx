import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useSlowNotice from "../hooks/useSlowNotice";
import ServerWakeNotice from "./ui/ServerWakeNotice";

function Spinner() {
    const slow = useSlowNotice(true);

    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-brand" />
            {slow && <ServerWakeNotice className="max-w-xs" />}
        </div>
    );
}

// Logged-in users only
export function ProtectedRoute({ children }) {
    const { user, loading } = useAuth();
    if (loading) return <Spinner />;
    return user ? children : <Navigate to="/login" replace />;
}

// Logged-out users only (login and signup pages)
export function GuestRoute({ children }) {
    const { user, loading } = useAuth();
    if (loading) return <Spinner />;
    return user ? <Navigate to="/app" replace /> : children;
}