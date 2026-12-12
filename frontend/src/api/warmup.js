// Wakes a sleeping free-tier server while the visitor reads the page. Failure is fine.
export const warmUpServer = () => {
    fetch(`${import.meta.env.VITE_API_URL}/api/health`, { cache: "no-store" }).catch(() => {});
};