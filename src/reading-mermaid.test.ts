import type { App, MarkdownPostProcessorContext } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import { ReadingMermaid } from "./reading-mermaid";
import { loadSettings } from "./settings/rockuml-settings";

const toolbar = vi.hoisted(() => vi.fn());

vi.mock("obsidian", () => ({
	MarkdownRenderChild: class {
		constructor(readonly containerEl: HTMLElement) {}
	},
}));
vi.mock("./diagram-toolbar", () => ({ diagramToolbar: toolbar }));

let mutate: (records: MutationRecord[]) => void;
const disconnect = vi.fn();

function diagram() {
	let current: { remove: () => void } | null = null;
	const element = {
		closest: () => null,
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
		constructor(callback: (records: MutationRecord[]) => void) { mutate = callback; }
		observe() {}
		disconnect = disconnect;
	});
	toolbar.mockImplementation((_app: App, element: ReturnType<typeof diagram>) => element.add());
});

it("gives a diagram re-rendered in place a new toolbar, exactly once", () => {
	const element = diagram();
	const container = {
		closest: () => null,
		contains: () => true,
		querySelectorAll: (selector: string) => selector === ".mermaid" ? [element] : [],
	};
	const reading = new ReadingMermaid(container as unknown as HTMLElement, {} as MarkdownPostProcessorContext, {} as App, new WeakMap(), vi.fn(), () => loadSettings(undefined));
	reading.onload();
	mutate([]);
	expect(toolbar).toHaveBeenCalledOnce();

	element.rerender();
	mutate([]);
	mutate([]);
	expect(toolbar).toHaveBeenCalledTimes(2);
	const replacement = element.toolbar();
	expect(replacement).not.toBeNull();

	reading.onunload();
	expect(disconnect).toHaveBeenCalledOnce();
	expect(replacement?.remove).toHaveBeenCalledOnce();
});
