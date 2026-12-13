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
		finish!: () => void;
		firstRender = new Promise<void>(resolve => { this.finish = resolve; });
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

it("resolves the watch once the embeds found have rendered", async () => {
	vi.stubGlobal("MutationObserver", class { observe() {} disconnect() {} });
	created.length = 0;
	const embeds = new PlantUmlEmbeds(
		{ metadataCache: { getFirstLinkpathDest: () => ({ extension: "puml" }) } } as unknown as App,
		{} as PlantUmlRenderer, () => ({}) as never,
	);
	const root = new FakeElement([new FakeElement(), new FakeElement()]);
	const owner = { register: vi.fn(), addChild: vi.fn() } as unknown as Component;
	const watched = vi.fn();
	void embeds.watch(root as unknown as HTMLElement, () => "note.md", owner).then(watched);
	expect(created).toHaveLength(2);
	const [first, second] = created as unknown as { finish: () => void }[];
	first.finish();
	await Promise.resolve();
	expect(watched).not.toHaveBeenCalled();
	second.finish();
	await vi.waitFor(() => expect(watched).toHaveBeenCalledOnce());
	vi.unstubAllGlobals();
});
