import type { App, WorkspaceLeaf } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import { ViewerReturn } from "./viewer-return";

const { pinAnchor, editor } = vi.hoisted(() => ({ pinAnchor: vi.fn(), editor: { id: "editor" } }));

vi.mock("obsidian", () => ({
	MarkdownView: class {
		contentEl = { querySelector: () => ({}) };
		constructor(readonly file: { path: string } | null, readonly mode: string) {}
		getViewType() { return "markdown"; }
		getMode() { return this.mode; }
	},
}));
vi.mock("./editor-anchor", () => ({ editorOf: () => editor, pinAnchor }));

const { MarkdownView } = await import("obsidian") as unknown as { MarkdownView: new (file: { path: string } | null, mode: string) => object };
const anchor = { line: 564, offset: 150 };

function leaf(view: object) {
	return { view } as unknown as WorkspaceLeaf;
}

beforeEach(() => {
	pinAnchor.mockReset();
});

it("waits while the leaf shows the viewer and pins the anchor once the note is back", () => {
	const returns = new ViewerReturn({} as App, "viewer");
	const target = leaf({ getViewType: () => "viewer" });
	returns.remember(target, "Mapa.md", anchor);
	returns.onLayoutChange();
	expect(pinAnchor).not.toHaveBeenCalled();

	(target as { view: object }).view = new MarkdownView({ path: "Mapa.md" }, "source");
	returns.onLayoutChange();
	expect(pinAnchor).toHaveBeenCalledExactlyOnceWith(editor, anchor);
	returns.onLayoutChange();
	expect(pinAnchor).toHaveBeenCalledOnce();
});

it("drops the anchor when the leaf moves to another note or to reading view", () => {
	const returns = new ViewerReturn({} as App, "viewer");
	const other = leaf(new MarkdownView({ path: "Other.md" }, "source"));
	const reading = leaf(new MarkdownView({ path: "Mapa.md" }, "preview"));
	returns.remember(other, "Mapa.md", anchor);
	returns.remember(reading, "Mapa.md", anchor);
	returns.onLayoutChange();
	(other as { view: object }).view = new MarkdownView({ path: "Mapa.md" }, "source");
	returns.onLayoutChange();
	expect(pinAnchor).not.toHaveBeenCalled();
});
