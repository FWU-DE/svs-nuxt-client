import type { HelpContent } from "./types";

/**
 * Loads the help content generated from content/help/** by the Vite plugin.
 * Kept in its own file so the (large) content lands in a separate chunk and can be mocked in tests.
 */
export const loadHelpContentModule = async (): Promise<HelpContent> => (await import("virtual:help-content")).default;
