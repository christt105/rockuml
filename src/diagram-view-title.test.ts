import { expect, it } from "vitest";
import { diagramViewTitle } from "./diagram-view-title";

it("names the tab after the note and the diagram number", () => {
	expect(diagramViewTitle({ language: "mermaid", source: "flowchart LR", noteName: "godosters", number: 3 })).toBe("godosters · 3");
});

it("keeps the generic title without a diagram", () => {
	expect(diagramViewTitle(undefined)).toBe("Diagram viewer");
});
