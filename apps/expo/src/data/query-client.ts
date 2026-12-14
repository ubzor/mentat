import { QueryClient } from "@tanstack/react-query";

/**
 * Singleton QueryClient shared by the whole app. Non-React code (the
 * voice-input engine, stage 0010) needs `invalidateQueries()` outside of
 * a component, so the client lives in its own module instead of the root
 * layout.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 0, staleTime: 0 } },
});
