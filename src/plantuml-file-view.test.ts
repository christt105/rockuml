import type { WorkspaceLeaf } from "obsidian";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PlantUmlFileView } from "./plantuml-file-view";
import { PlantUmlRenderer } from "./plantuml-renderer";
import { loadSettings } from "./settings/rockuml-settings";

const { request, save, saveLayout, show, reset, resize, setStatus, read, modify } = vi.hoisted(() => ({
	request: vi.fn(), save: vi.fn(), saveLayout: vi.fn(), show: vi.fn(), reset: vi.fn(), resize: vi.fn(), setStatus: vi.fn(),
	read: vi.fn(), modify: { callback: undefined as ((file: { path: string }) => void) | undefined },
}));

function element() {
	const node = Object.assign(new EventTarget(), {
		value: "",
		hidden: false,
		focused: false,
		win: { setTimeout, clearTimeout, getComputedStyle: () => ({ lineHeight: "20px" }) },
		clientHeight: 100,
		scrollTop: 0,
		focus: vi.fn(),
		setSelectionRange: vi.fn(),
		ownerDocument: {},
		buttons: new Map<string, EventTarget>(),
		attributes: new Map<string, string>(),
		addClass: vi.fn(),
		setText: setStatus,
		matches: () => node.focused,
		setAttribute: (name: string, value: string) => node.attributes.set(name, value),
		createDiv: () => element(),
		createSpan: () => element(),
		createEl: (tag: string, options: { text?: string }) => {
			const child = element();
			node.buttons.set(options.text ?? tag, child);
			return child;
		},
	});
	return node;
}

vi.mock("obsidian", () => ({
	Scope: class { register() {} },
	TextFileView: class {
		contentEl = element();
		app = {
			workspace: { requestSaveLayout: saveLayout },
			vault: {
				getFileByPath: (path: string) => ({ path }),
				cachedRead: read,
				on: (_name: string, callback: typeof modify.callback) => { modify.callback = callback; },
			},
		};
		file = { basename: "Example", path: "diagrams/Example.puml" };
		requestSave = save;
		getState() { return { file: this.file.path }; }
		setState() { return Promise.resolve(); }
		save() { return Promise.resolve(); }
		onClose() { return Promise.resolve(); }
		addChild = (child: { onload?(): void }) => { child.onload?.(); return child; };
		registerDomEvent = (target: EventTarget, name: string, action: EventListener) => target.addEventListener(name, action);
	},
	Component: class {
		registerEvent() {}
	},
	requestUrl: request,
}));

vi.mock("./diagram-canvas", () => ({
	DiagramCanvas: class {
		show = show;
		reset = reset;
		resize = resize;
		get svg() {
			return show.mock.lastCall?.[0] as unknown;
		}
	},
}));

vi.mock("./control-group", () => ({
	createControlGroup: (host: ReturnType<typeof element>) => host,
}));
vi.mock("./diagram-toolbar", () => ({ diagramToolbar: vi.fn(() => ({ hidden: false })) }));
vi.mock("./plantuml-svg", () => ({
	parsePlantUmlSvg: () => ({}),
	sanitizePlantUmlSvg: () => ({}),
}));

const server = "https://example.test";
const first = "@startuml\nA -> B\n@enduml";
const second = "@startuml\nB -> C\n@enduml";

beforeEach(() => {
	vi.useFakeTimers();
	vi.resetAllMocks();
	request.mockResolvedValue({ status: 200, text: "svg" });
});

afterEach(() => vi.useRealTimers());

async function open(source: string, serverUrl = server, mode = "diagram") {
	const view = new PlantUmlFileView({} as WorkspaceLeaf, new PlantUmlRenderer(), () => loadSettings({ plantUmlServerUrl: serverUrl }));
	await view["onOpen"]();
	await view.setState({ file: "diagrams/Example.puml", mode }, { history: false });
	view.setViewData(source, true);
	await vi.advanceTimersByTimeAsync(0);
	const editor = view["editor"] as unknown as ReturnType<typeof element>;
	const edit = (value: string) => {
		editor.value = value;
		editor.dispatchEvent(new Event("input"));
	};
	return { view, editor, edit };
}

it("restores source mode and saves source edits without contacting the server", async () => {
	const source = first.replace(/\n/g, "\r\n");
	const { view, edit } = await open(source, server, "source");
	expect(view.getState()).toEqual({ file: "diagrams/Example.puml", mode: "source" });
	expect(view.getViewData()).toBe(source);
	edit(second);
	expect(view.getViewData()).toBe(second.replace(/\n/g, "\r\n"));
	await vi.advanceTimersByTimeAsync(300);
	expect(save).toHaveBeenCalledOnce();
	expect(request).not.toHaveBeenCalled();
});

it("debounces split-mode edits and keeps the previous SVG after a syntax error", async () => {
	const { view, edit } = await open(first, server, "split");
	expect(request).toHaveBeenCalledOnce();
	expect(show).toHaveBeenCalledOnce();
	expect(view["preview"].hidden).toBe(false);
	expect(view["editor"].hidden).toBe(false);
	request.mockResolvedValueOnce({ status: 400, text: "syntax error SVG" });
	edit(second);
	await vi.advanceTimersByTimeAsync(250);
	edit(second.replace("B -> C", "invalid"));
	await vi.advanceTimersByTimeAsync(299);
	expect(request).toHaveBeenCalledOnce();
	await vi.advanceTimersByTimeAsync(1);
	expect(request).toHaveBeenCalledTimes(2);
	expect(save).toHaveBeenCalledTimes(2);
	expect(setStatus).toHaveBeenLastCalledWith("The diagram contains a syntax error.");
	expect(show).toHaveBeenCalledOnce();
	expect(reset).toHaveBeenCalledOnce();
});

it("reloads a changed file once and asks the canvas to preserve its position", async () => {
	const { view, editor } = await open(first);
	editor.focused = true;
	view.setViewData(second, false);
	await vi.advanceTimersByTimeAsync(0);
	expect(request).toHaveBeenCalledOnce();
	editor.focused = false;
	editor.dispatchEvent(new Event("blur"));
	await vi.advanceTimersByTimeAsync(0);
	expect(request).toHaveBeenCalledTimes(2);
	expect(show).toHaveBeenLastCalledWith(expect.anything(), "plantuml", true);
	expect(reset).toHaveBeenCalledOnce();
	view.setViewData(second, false);
	await vi.advanceTimersByTimeAsync(0);
	expect(show).toHaveBeenCalledTimes(2);
	expect(save).not.toHaveBeenCalled();
});

it("hides the status before drawing, so the diagram is fitted to the final viewport", async () => {
	const { view } = await open(first);
	let statusHidden: boolean | undefined;
	show.mockImplementationOnce(() => { statusHidden = view["status"].hidden; });
	view.setViewData(second, false);
	await vi.advanceTimersByTimeAsync(0);
	expect(statusHidden).toBe(true);
});

it("switches between diagrams and fits each new selection", async () => {
	const { view } = await open(`${first}\n${second}`);
	expect(view["previous"].disabled).toBe(true);
	view["next"].dispatchEvent(new Event("click"));
	await vi.advanceTimersByTimeAsync(0);
	expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ body: second }));
	expect(view["next"].disabled).toBe(true);
	expect(reset).toHaveBeenCalledTimes(2);
});

it("opens a fragment that fails to render as source and persists the new mode", async () => {
	request.mockResolvedValueOnce({ status: 400, text: "syntax error SVG" });
	const { view } = await open("invalid fragment");
	expect(request).toHaveBeenCalledWith(expect.objectContaining({ body: "@startuml\ninvalid fragment\n@enduml" }));
	expect(view.getState()).toMatchObject({ mode: "source" });
	expect(setStatus).toHaveBeenLastCalledWith(expect.stringContaining("syntax error"));
	expect(saveLayout).toHaveBeenCalledOnce();
});

it("shows the shared setup instructions when no server is configured", async () => {
	await open(first, "");
	expect(setStatus).toHaveBeenLastCalledWith(expect.stringContaining("Set a PlantUML server URL in RockUML settings"));
	expect(request).not.toHaveBeenCalled();
});

it("discards an old in-flight render when a new file opens", async () => {
	let resolveOld!: (result: { status: number; text: string }) => void;
	request.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
	const { view } = await open(first);
	view.setViewData(second, true);
	await vi.advanceTimersByTimeAsync(0);
	resolveOld({ status: 400, text: "stale error" });
	await vi.advanceTimersByTimeAsync(0);
	expect(show).toHaveBeenCalledOnce();
	expect(setStatus).toHaveBeenLastCalledWith("");
});

it("refreshes the file preview when an included file is modified and caches the expanded text", async () => {
	read.mockResolvedValue("class Original");
	await open("@startuml\n!include types.iuml\n@enduml");
	expect(read).toHaveBeenLastCalledWith({ path: "diagrams/types.iuml" });
	expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ body: "@startuml\nclass Original\n@enduml" }));

	modify.callback?.({ path: "unrelated.iuml" });
	await vi.advanceTimersByTimeAsync(0);
	expect(read).toHaveBeenCalledOnce();

	modify.callback?.({ path: "diagrams/types.iuml" });
	await vi.advanceTimersByTimeAsync(0);
	expect(read).toHaveBeenCalledTimes(2);
	expect(request).toHaveBeenCalledOnce();

	read.mockResolvedValue("class Updated");
	modify.callback?.({ path: "diagrams/types.iuml" });
	await vi.advanceTimersByTimeAsync(0);
	expect(request).toHaveBeenCalledTimes(2);
	expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ body: "@startuml\nclass Updated\n@enduml" }));
});

it("shows the server message with the line in the file and jumps to it from the status", async () => {
	const header = (line: string) => ({ "x-plantuml-diagram-error": "Bad name", "x-plantuml-diagram-error-line": line });
	request.mockResolvedValueOnce({ status: 400, text: "svg", headers: header("2") });
	const { view, editor } = await open("' note\n@startuml\nclass A\nbad\n@enduml");
	expect(setStatus).toHaveBeenCalledWith("Syntax error at line 4: Bad name");
	expect(view["jumpButton"].hidden).toBe(false);
	expect(setStatus).toHaveBeenLastCalledWith("Go to line 4");
	editor.value = "' note\n@startuml\nclass A\nbad\n@enduml";
	view["jumpButton"].dispatchEvent(new Event("click"));
	expect(view.getState()).toMatchObject({ mode: "split" });
	expect(editor.hidden).toBe(false);
	expect(editor.focus).toHaveBeenCalledOnce();
	expect(editor.setSelectionRange).toHaveBeenCalledExactlyOnceWith(25, 28);
	expect(editor.scrollTop).toBe(10);
});

it("names the included file and offers no jump when the error is outside the open file", async () => {
	read.mockResolvedValue("class A\nbad");
	request.mockResolvedValueOnce({ status: 400, text: "svg", headers: { "x-plantuml-diagram-error": "Bad name", "x-plantuml-diagram-error-line": "2" } });
	const { view } = await open("@startuml\n!include types.iuml\n@enduml");
	expect(setStatus).toHaveBeenLastCalledWith("Syntax error at diagrams/types.iuml:2: Bad name");
	expect(view["jumpButton"].hidden).toBe(true);
});

it("keeps the plain message and no jump when the server sends no error headers", async () => {
	request.mockResolvedValueOnce({ status: 400, text: "svg" });
	const { view } = await open(first);
	expect(setStatus).toHaveBeenLastCalledWith("The diagram contains a syntax error.");
	expect(view["jumpButton"].hidden).toBe(true);
});

it("shows a message and hides the toolbar for a file with no diagram content, then restores both", async () => {
	const { view, edit } = await open("@startuml\nskinparam monochrome true\n@enduml");
	expect(request).not.toHaveBeenCalled();
	expect(setStatus).toHaveBeenCalledWith("This file has no diagram content.");
	expect(setStatus).toHaveBeenLastCalledWith("Open in Source");
	expect(view["actions"].hidden).toBe(true);
	view["jumpButton"].dispatchEvent(new Event("click"));
	expect(view.getState()).toMatchObject({ mode: "source" });
	edit("@startuml\nA -> B\n@enduml");
	view["changeMode"]("split");
	view["scheduleRender"]();
	await vi.advanceTimersByTimeAsync(300);
	expect(request).toHaveBeenCalledOnce();
	expect(view["actions"].hidden).toBe(false);
});
