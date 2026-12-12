import type { App, MarkdownPostProcessorContext, WorkspaceLeaf } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import type { Diagram } from "./diagram";
import { diagramToolbar } from "./diagram-toolbar";
import { DiagramView } from "./diagram-view";
import { PlantUmlBlock } from "./plantuml-block";
import { PlantUmlRenderer } from "./plantuml-renderer";
import { loadSettings } from "./settings/rockuml-settings";

const { platform, request, read, show, subscribe } = vi.hoisted(() => ({
	platform: { isMobile: false },
	request: vi.fn(),
	read: vi.fn(),
	show: vi.fn(),
	subscribe: vi.fn(),
}));

const vault = {
	getFileByPath: (path: string) => ({ path }),
	cachedRead: read,
	on: subscribe,
};

function host() {
	const status = { setText: vi.fn(), hidden: false, prepend: vi.fn() };
	const placeholder = { setCssProps: vi.fn(), replaceWith: vi.fn(), remove: vi.fn() };
	const element = {
		ownerDocument: {},
		addClass: vi.fn(),
		createDiv: (options: unknown) => options === "rockuml-placeholder" ? placeholder : status,
		replaceChildren: vi.fn(),
		append: vi.fn(),
		closest: vi.fn(),
		querySelector: vi.fn(),
	};
	return { element, status, placeholder };
}

vi.mock("obsidian", () => {
	class Component {
		registerEvent() {}
		addChild(child: { onload(): void }) {
			child.onload?.();
			return child;
		}
	}
	return {
		Component,
		Platform: platform,
		Scope: class { register() {} },
		ItemView: class extends Component {
			contentEl = host().element;
			containerEl = { querySelector: () => null };
			app = { vault };
			setState() { return Promise.resolve(); }
		},
		MarkdownRenderChild: class extends Component {
			constructor(readonly containerEl: unknown) { super(); }
		},
		requestUrl: request,
	};
});

vi.mock("./diagram-toolbar", () => ({ diagramToolbar: vi.fn() }));
vi.mock("./diagram-canvas", () => ({
	DiagramCanvas: class {
		reset() {}
		setStatus() {}
		show = show;
		exportSvg = "export svg";
	},
}));
vi.mock("./diagram-note", () => ({
	diagramNote: () => ({ noteName: "Architecture", section: { text: "" }, start: 0, end: 9 }),
}));
vi.mock("./mermaid-render", () => ({ renderMermaid: vi.fn() }));
vi.mock("./plantuml-svg", () => ({
	parsePlantUmlSvg: () => ({}),
	sanitizePlantUmlSvg: () => ({ viewBox: { baseVal: { width: 100, height: 100 } } }),
}));

const source = "@startuml\n!include diagrams/Shared.iuml\n@enduml";
const sourcePath = "design/Architecture.md";
const includePath = "design/diagrams/Shared.iuml";
const getSettings = () => loadSettings({ plantUmlServerUrl: "https://example.test" });

beforeEach(() => {
	vi.resetAllMocks();
	request.mockResolvedValue({ status: 200, text: "svg" });
	read.mockResolvedValue("class Original");
});

function mountBlock(renderer: PlantUmlRenderer) {
	const { element, status, placeholder } = host();
	const block = new PlantUmlBlock(
		element as unknown as HTMLElement, { sourcePath } as MarkdownPostProcessorContext,
		{ vault } as unknown as App, source, renderer, vi.fn(), getSettings,
	);
	block.onload();
	return { status, element, placeholder, block };
}

function modify(path: string) {
	for (const [, callback] of subscribe.mock.calls as [string, (file: { path: string }) => void][]) {
		callback({ path });
	}
}

it("resolves includes relative to the note and refreshes the block and its open tab after a modification", async () => {
	const renderer = new PlantUmlRenderer();
	const { status, element } = mountBlock(renderer);
	await vi.waitFor(() => expect(element.append).toHaveBeenCalledOnce());
	expect(read).toHaveBeenCalledExactlyOnceWith({ path: includePath });
	expect(request).toHaveBeenCalledWith(expect.objectContaining({ body: "@startuml\nclass Original\n@enduml" }));

	const getDiagram = vi.mocked(diagramToolbar).mock.calls[0][2] as () => Promise<Diagram>;
	const diagram = await getDiagram();
	expect(diagram).toMatchObject({ source, sourcePath });
	const view = new DiagramView({} as WorkspaceLeaf, renderer, getSettings);
	await view["onOpen"]();
	await view.setState({ diagram }, { history: false });
	expect(show).toHaveBeenCalledOnce();
	expect(request).toHaveBeenCalledOnce();

	modify("elsewhere/Shared.iuml");
	expect(read).toHaveBeenCalledTimes(2);
	read.mockResolvedValue("class Updated");
	const replaceWith = vi.fn();
	element.querySelector.mockImplementation((selector: string) => selector === ":scope > svg" ? { replaceWith } : {});
	modify(includePath);
	await vi.waitFor(() => expect(replaceWith).toHaveBeenCalledOnce());
	expect(show).toHaveBeenCalledTimes(2);
	expect(request).toHaveBeenCalledTimes(2);
	expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ body: "@startuml\nclass Updated\n@enduml" }));
	expect(status.hidden).toBe(true);
});

it("reserves the size of the last render when the block mounts again", async () => {
	const renderer = new PlantUmlRenderer();
	const first = mountBlock(renderer);
	await vi.waitFor(() => expect(first.element.append).toHaveBeenCalledOnce());
	expect(first.placeholder.setCssProps).not.toHaveBeenCalled();

	const second = mountBlock(renderer);
	expect(second.status.hidden).toBe(true);
	expect(second.placeholder.setCssProps).toHaveBeenCalledExactlyOnceWith({ width: "100px", "aspect-ratio": "100 / 100" });
	await vi.waitFor(() => expect(second.placeholder.replaceWith).toHaveBeenCalledOnce());
	expect(second.element.append).not.toHaveBeenCalled();
	expect(second.status.hidden).toBe(true);
});

it("settles its first render once the diagram is in place", async () => {
	const appended: number[] = [];
	const { element, block } = mountBlock(new PlantUmlRenderer());
	await block.firstRender.then(() => appended.push(element.append.mock.calls.length));
	expect(appended).toEqual([1]);
});

it("settles its first render when it unloads before the server answers", async () => {
	request.mockReturnValue(new Promise(() => undefined));
	const { block } = mountBlock(new PlantUmlRenderer());
	block.onunload();
	await expect(block.firstRender).resolves.toBeUndefined();
});

it("drops the reserved space when the render fails", async () => {
	const renderer = new PlantUmlRenderer();
	renderer.sizes.set(`${sourcePath}\n${source}`, { width: 10, height: 20 });
	read.mockRejectedValue(new Error("Cannot read file"));
	const { status, placeholder } = mountBlock(renderer);
	await vi.waitFor(() => expect(placeholder.remove).toHaveBeenCalledOnce());
	expect(status.hidden).toBe(false);
});

it("shows include read errors in the note without sending a partial render", async () => {
	read.mockRejectedValue(new Error("Cannot read file"));
	const { status } = mountBlock(new PlantUmlRenderer());
	await vi.waitFor(() => expect(status.setText).toHaveBeenCalledWith(
		'Could not read PlantUML include "design/diagrams/Shared.iuml" from "design/Architecture.md".',
	));
	expect(status.hidden).toBe(false);
	expect(request).not.toHaveBeenCalled();
});

it("shows the server message with the note line, or the included file", async () => {
	const lines = (headers: Record<string, string>, section: unknown) => {
		request.mockResolvedValueOnce({ status: 400, text: "svg", headers });
		const { element, status } = host();
		const block = new PlantUmlBlock(
			element as unknown as HTMLElement, { sourcePath, getSectionInfo: () => section } as unknown as MarkdownPostProcessorContext,
			{ vault } as unknown as App, "@startuml\nclass A\nbad\n@enduml", new PlantUmlRenderer(), vi.fn(), getSettings,
		);
		block.onload();
		return status;
	};
	const own = lines({ "x-plantuml-diagram-error": "Bad name", "x-plantuml-diagram-error-line": "2" }, { lineStart: 10 });
	await vi.waitFor(() => expect(own.setText).toHaveBeenCalledWith("Syntax error at line 14: Bad name"));
	read.mockResolvedValue("x");
	const plain = lines({}, { lineStart: 10 });
	await vi.waitFor(() => expect(plain.setText).toHaveBeenCalledWith("The diagram contains a syntax error."));
});

it("offers the export and copy actions of the note in the viewer tab", async () => {
	const renderer = new PlantUmlRenderer();
	const view = new DiagramView({} as WorkspaceLeaf, renderer, getSettings);
	await view["onOpen"]();
	const diagram: Diagram = { language: "plantuml", source, sourcePath, noteName: "Architecture", number: 2 };
	await view.setState({ diagram }, { history: false });

	expect(diagramToolbar).toHaveBeenCalledOnce();
	const [, , getDiagram, open, , language, actions, renderExport] = vi.mocked(diagramToolbar).mock.calls[0];
	expect(open).toBeUndefined();
	expect(language).toBe("plantuml");
	expect(getDiagram()).toEqual(diagram);
	expect(actions?.svg()).toBe("export svg");
	expect(actions?.showNumber()).toBe(true);

	await renderExport?.(text => text.replace("@enduml", "!theme dark\n@enduml"));
	expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ body: "@startuml\nclass Original\n!theme dark\n@enduml" }));

	await view.setState({}, { history: false });
	expect(() => getDiagram()).toThrow("The diagram is no longer available.");
	expect(diagramToolbar).toHaveBeenCalledOnce();
});

it("lets the viewer join the leaf history only on mobile", () => {
	const renderer = new PlantUmlRenderer();
	expect(new DiagramView({} as WorkspaceLeaf, renderer, getSettings).navigation).toBe(false);
	platform.isMobile = true;
	expect(new DiagramView({} as WorkspaceLeaf, renderer, getSettings).navigation).toBe(true);
	platform.isMobile = false;
});
