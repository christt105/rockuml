import type { App, TFile } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import { PlantUmlEmbed } from "./plantuml-embed";
import { PlantUmlRenderer } from "./plantuml-renderer";
import { loadSettings } from "./settings/rockuml-settings";

const { request, read } = vi.hoisted(() => ({ request: vi.fn(), read: vi.fn() }));

vi.mock("obsidian", () => {
	class Component {
		registerEvent() {}
		registerDomEvent() {}
		addChild(child: { onload?(): void }) {
			child.onload?.();
			return child;
		}
	}
	return { Component, requestUrl: request };
});
vi.mock("./diagram-toolbar", () => ({ diagramToolbar: vi.fn() }));
vi.mock("./svg-size", () => ({ svgSize: vi.fn() }));
vi.mock("./plantuml-svg", () => ({ parsePlantUmlSvg: () => ({}), sanitizePlantUmlSvg: () => ({}) }));

const vault = { cachedRead: read, getFileByPath: (path: string) => ({ path }), on: vi.fn() };

beforeEach(() => {
	vi.resetAllMocks();
});

function mount(subpath = "2") {
	const status = { setText: vi.fn(), hidden: false };
	const container = {
		ownerDocument: {}, createDiv: () => status, querySelector: () => null, append: vi.fn(), remove: vi.fn(),
	};
	const embed = { createDiv: () => container, addClass: vi.fn(), removeClass: vi.fn(), querySelector: () => null };
	new PlantUmlEmbed(
		embed as unknown as HTMLElement, `Shared.puml#${subpath}`, { vault } as unknown as App, { path: "design/Shared.puml" } as TFile, subpath,
		new PlantUmlRenderer(), vi.fn(), () => loadSettings({ plantUmlServerUrl: "https://example.test" }),
	).onload();
	return status;
}

it("shows the server message with the line in the embedded file", async () => {
	read.mockResolvedValue("@startuml\nclass A\n@enduml\n\n@startuml\nclass B\nbad\n@enduml");
	request.mockResolvedValue({ status: 400, text: "svg", headers: { "x-plantuml-diagram-error": "Bad name", "x-plantuml-diagram-error-line": "2" } });
	const status = mount();
	await vi.waitFor(() => expect(status.setText).toHaveBeenCalledWith("Syntax error at line 7: Bad name"));
});

it("keeps the plain message without the error headers", async () => {
	read.mockResolvedValue("@startuml\nbad\n@enduml");
	request.mockResolvedValue({ status: 400, text: "svg" });
	const status = mount("");
	await vi.waitFor(() => expect(status.setText).toHaveBeenCalledWith("The diagram contains a syntax error."));
});
