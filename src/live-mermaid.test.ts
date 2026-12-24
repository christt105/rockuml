import type { EditorView } from "@codemirror/view";
import type { App } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import { LiveMermaid } from "./live-mermaid";
import { loadSettings } from "./settings/rockuml-settings";

const toolbar = vi.hoisted(() => vi.fn());

vi.mock("obsidian", () => ({ editorInfoField: {} }));
vi.mock("./diagram-toolbar", () => ({ diagramToolbar: toolbar }));

let mutate: () => void;
const disconnect = vi.fn();

function diagram() {
	let current: { remove: () => void } | null = null;
	const element = {
		querySelector: (selector: string) => selector === ":scope > svg" ? {} : current,
		add() {
			const added = { remove: vi.fn(() => { current = null; }) };
			current = added;
			return added;
		},
		rerender: () => { current = null; },
		toolbar: () => current,
	};
	return element;
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.stubGlobal("MutationObserver", class {
		constructor(callback: () => void) { mutate = callback; }
		observe() {}
		disconnect = disconnect;
	});
	toolbar.mockImplementation((_app: App, element: ReturnType<typeof diagram>) => element.add());
});

it("gives a diagram re-rendered in place a new toolbar, exactly once", () => {
	const element = diagram();
	const contentDOM = {
		contains: () => true,
		querySelectorAll: () => [{ querySelector: () => element }],
	};
	const live = new LiveMermaid({} as App, { contentDOM } as unknown as EditorView, vi.fn(), () => loadSettings(undefined));
	mutate();
	expect(toolbar).toHaveBeenCalledOnce();

	element.rerender();
	mutate();
	mutate();
	expect(toolbar).toHaveBeenCalledTimes(2);
	const replacement = element.toolbar();
	expect(replacement).not.toBeNull();

	live.destroy();
	expect(disconnect).toHaveBeenCalledOnce();
	expect(replacement?.remove).toHaveBeenCalledOnce();
	expect(element.toolbar()).toBeNull();
});
