import type { App, ButtonComponent, Plugin, Setting, SettingGroup } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import { RockUmlSettingTab } from "./RockUmlSettingTab";

const { check } = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock("../plantuml-server-check", () => ({ checkPlantUmlServer: check }));
vi.mock("obsidian", () => ({
	PluginSettingTab: class {
		private values = new Map<string, unknown>();
		getControlValue(key: string) { return this.values.get(key); }
		setControlValue(key: string, value: unknown) { this.values.set(key, value); }
	},
}));

const urlKey = "plantUmlServerUrl";
const server = "https://example.test/plantuml";

function renderRow(tab: RockUmlSettingTab) {
	const group = tab.getSettingDefinitions().find(item => "type" in item && item.type === "group" && item.heading === "PlantUML");
	if (!group || !("type" in group) || group.type !== "group") {
		throw new Error("Missing PlantUML group");
	}
	const index = group.items?.findIndex(item => "name" in item && item.name === "Test connection") ?? -1;
	const url = group.items?.[index - 1];
	const row = group.items?.[index];
	expect(url).toMatchObject({ control: { key: urlKey } });
	if (!row || !("render" in row) || !row.render) {
		throw new Error("Missing test connection row");
	}
	const status = { textContent: "", ownerDocument: {} };
	const createDiv = vi.fn(() => status);
	const button = {
		buttonEl: { setAttribute: vi.fn() },
		setButtonText: vi.fn(),
		setDisabled: vi.fn(),
		onClick: vi.fn<(handler: () => Promise<void>) => void>(),
	};
	const setting = { descEl: { createDiv }, addButton: (build: (button: ButtonComponent) => void) => build(button as unknown as ButtonComponent) };
	const cleanup = row.render(setting as unknown as Setting, {} as SettingGroup);
	return { status, createDiv, button, click: button.onClick.mock.calls[0][0], cleanup };
}

beforeEach(() => check.mockReset());

it("reads the saved URL at click time and clears the accessible status when it changes", async () => {
	const tab = new RockUmlSettingTab({} as App, {} as Plugin);
	const row = renderRow(tab);
	check.mockResolvedValue("PlantUML rendered a class diagram.");
	await tab.setControlValue(urlKey, server);
	const pending = row.click();
	expect(row.createDiv).toHaveBeenCalledWith({ attr: { role: "status" } });
	expect(row.status.textContent).toBe("Testing connection…");
	expect(row.button.setDisabled).toHaveBeenLastCalledWith(true);
	expect(check).toHaveBeenCalledWith(server, row.status.ownerDocument);
	await pending;
	expect(row.status.textContent).toBe("PlantUML rendered a class diagram.");
	expect(row.button.setDisabled).toHaveBeenLastCalledWith(false);
	await tab.setControlValue("exportTheme", "dark");
	expect(row.status.textContent).toBe("PlantUML rendered a class diagram.");
	await tab.setControlValue(urlKey, "https://other.example.test");
	expect(row.status.textContent).toBe("");
});

it("ignores a pending result after the URL changes or its row is destroyed", async () => {
	const tab = new RockUmlSettingTab({} as App, {} as Plugin);
	const row = renderRow(tab);
	let finishOld: (result: string) => void = () => {};
	check.mockReturnValueOnce(new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce("New result");
	const old = row.click();
	await tab.setControlValue(urlKey, server);
	expect(row.status.textContent).toBe("");
	expect(row.button.setDisabled).toHaveBeenLastCalledWith(false);
	await row.click();
	finishOld("Old result");
	await old;
	expect(row.status.textContent).toBe("New result");

	check.mockResolvedValueOnce("Result for the destroyed row");
	const pending = row.click();
	if (!row.cleanup) {
		throw new Error("Missing test connection cleanup");
	}
	row.cleanup();
	await pending;
	expect(row.status.textContent).toBe("Testing connection…");
	expect(row.button.setDisabled).toHaveBeenLastCalledWith(true);
});
