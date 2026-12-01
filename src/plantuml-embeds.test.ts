import type { App, Component } from "obsidian";
import { expect, it, vi } from "vitest";
import { PlantUmlEmbeds } from "./plantuml-embeds";
import type { PlantUmlRenderer } from "./plantuml-renderer";

vi.mock("obsidian", () => ({ Component: class {} }));
vi.mock("./plantuml-files", () => ({ plantUmlExtensions: ["puml"] }));
vi.mock("./plantuml-file-view", () => ({ plantUmlFileViewType: "view" }));

const created: { unload: () => void }[] = [];

vi.mock("./plantuml-embed", () => ({
	PlantUmlEmbed: class {
		container = { parentElement: undefined as unknown };
		unload = vi.fn();
		constructor(readonly embed: unknown, readonly src: string) {
			this.container.parentElement = embed;
			created.push(this);
		}
	},
}));

class FakeElement {
	connected = true;
	constructor(private readonly children?: FakeElement[]) {}
	get isConnected() { return this.connected; }
	matches() { return this.children === undefined; }
	querySelectorAll() { return this.children ?? []; }
	getAttribute() { return "x.puml"; }
	instanceOf() { return true; }
}

it("unloads the embed of a detached element", () => {
	const embeds = new PlantUmlEmbeds(
		{ metadataCache: { getFirstLinkpathDest: () => ({ extension: "puml" }) } } as unknown as App,
		{} as PlantUmlRenderer, () => ({}) as never,
	);
	const embed = new FakeElement();
	const wrapper = new FakeElement([embed]);
	const removeChild = vi.fn();
	const owner = { removeChild, addChild: vi.fn() } as unknown as Component;
	const internals = embeds as unknown as {
		mount(embed: unknown, path: string, owner: Component): void;
		release(removed: unknown, owner: Component): void;
	};
	internals.mount(embed, "note.md", owner);
	expect(created).toHaveLength(1);
	internals.release(wrapper, owner);
	expect(removeChild).not.toHaveBeenCalled();
	embed.connected = false;
	internals.release(wrapper, owner);
	expect(removeChild).toHaveBeenCalledWith(created[0]);
	internals.release(wrapper, owner);
	expect(removeChild).toHaveBeenCalledTimes(1);
});
