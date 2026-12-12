import { useEffect, useState } from "react";

// True once `active` has stayed true for longer than `delayMs`
export default function useSlowNotice(active, delayMs = 4000) {
    const [slow, setSlow] = useState(false);

    useEffect(() => {
        if (!active) return;
        const timer = setTimeout(() => setSlow(true), delayMs);
        return () => {
            clearTimeout(timer);
            setSlow(false);
        };
    }, [active, delayMs]);

    return active && slow;
}