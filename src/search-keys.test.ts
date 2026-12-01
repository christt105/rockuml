import type { Scope } from "obsidian";
import { expect, it, vi } from "vitest";
import type { DiagramCanvas } from "./diagram-canvas";
import { registerSearchKeys } from "./search-keys";

function setup(open: boolean, passThrough = false) {
	const handlers = new Map<string, () => boolean>();
	const scope = { register: (_mods: string[], key: string, handler: () => boolean) => { handlers.set(key, handler); } } as unknown as Scope;
	const openSearch = vi.fn();
	const canvas = { openSearch, closeSearch: vi.fn(() => open) } as unknown as DiagramCanvas;
	registerSearchKeys(scope, () => canvas, () => passThrough);
	return { handlers, openSearch };
}

it("opens the search and consumes Mod+F", () => {
	const { handlers, openSearch } = setup(false);
	expect(handlers.get("f")?.()).toBe(false);
	expect(openSearch).toHaveBeenCalled();
});

it("lets Mod+F fall through when the pass-through check is true", () => {
	const { handlers, openSearch } = setup(false, true);
	expect(handlers.get("f")?.()).toBe(true);
	expect(openSearch).not.toHaveBeenCalled();
});

it("consumes Escape only while the search is open", () => {
	expect(setup(true).handlers.get("Escape")?.()).toBe(false);
	expect(setup(false).handlers.get("Escape")?.()).toBe(true);
});
