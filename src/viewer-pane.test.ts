import { expect, it } from "vitest";
import { viewerPane } from "./viewer-pane";

it("opens a new tab on desktop", () => {
	expect(viewerPane(false)).toBe("tab");
});

it("reuses the current leaf on mobile", () => {
	expect(viewerPane(true)).toBe(false);
});
