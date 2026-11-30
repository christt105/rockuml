import type { Plugin } from "obsidian";
import { beforeEach, expect, it, vi } from "vitest";
import { registerPlantUmlFiles } from "./plantuml-files";
import { plantUmlFileViewType } from "./plantuml-file-view";
import { PlantUmlRenderer } from "./plantuml-renderer";
import { loadSettings } from "./settings/rockuml-settings";

const { Folder, notice } = vi.hoisted(() => ({
	Folder: class {
		constructor(readonly path: string) {}
		isRoot() { return this.path === "/"; }
	},
	notice: vi.fn(),
}));

vi.mock("obsidian", () => ({ TFolder: Folder, Notice: notice }));
vi.mock("./plantuml-file-view", () => ({ PlantUmlFileView: vi.fn(), plantUmlFileViewType: "rockuml-plantuml-file" }));

function setup(activeFolder?: string) {
	const leaf = { setViewState: vi.fn() };
	const workspace = {
		getActiveFile: () => activeFolder ? { parent: new Folder(activeFolder) } : null,
		getLeaf: vi.fn(() => leaf),
		revealLeaf: vi.fn(),
		on: vi.fn(),
	};
	const vault = {
		getRoot: () => new Folder("/"),
		getAbstractFileByPath: vi.fn(),
		create: vi.fn((path: string) => Promise.resolve({ path })),
	};
	const plugin = {
		app: { workspace, vault },
		addCommand: vi.fn(),
		registerView: vi.fn(),
		registerExtensions: vi.fn(),
		registerEvent: vi.fn(),
	};
	const register = () => registerPlantUmlFiles(plugin as unknown as Plugin, new PlantUmlRenderer(), () => loadSettings(undefined));
	return { plugin, leaf, register, workspace, vault };
}

beforeEach(() => vi.clearAllMocks());

it("registers unclaimed extensions independently and reports both conflicting extensions", () => {
	const { plugin, register } = setup();
	plugin.registerExtensions.mockImplementation(([extension]: string[]) => {
		if (extension === "puml" || extension === "pu") {
			throw new Error("Extension is registered");
		}
	});
	register();
	expect(plugin.registerView).toHaveBeenCalledWith(plantUmlFileViewType, expect.any(Function));
	expect(plugin.registerExtensions.mock.calls).toEqual(
		["puml", "plantuml", "pu", "iuml"].map(extension => [[extension], plantUmlFileViewType]),
	);
	expect(notice).toHaveBeenCalledWith(expect.stringContaining(".puml, .pu. Disable the PlantUML plugin"), 0);
	expect(plugin.addCommand).toHaveBeenCalledOnce();
});

it.each([[undefined, "New PlantUML diagram.puml"], ["diagrams", "diagrams/New PlantUML diagram.puml"]])(
	"creates and opens a starter file from the command with active folder %j", async (folder, path) => {
		const { plugin, register, vault, leaf, workspace } = setup(folder);
		register();
		const command = plugin.addCommand.mock.calls[0][0] as { callback: () => void };
		command.callback();
		await vi.waitFor(() => expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf));
		expect(vault.create).toHaveBeenCalledWith(path, "@startuml\nAlice -> Bob: Hello\n@enduml\n");
		expect(leaf.setViewState).toHaveBeenCalledWith({ type: plantUmlFileViewType, state: { file: path }, active: true });
	},
);

it("creates in the clicked folder and picks a free name when the starter file exists", async () => {
	const { register, workspace, vault } = setup();
	register();
	const item = { setTitle: vi.fn().mockReturnThis(), setIcon: vi.fn().mockReturnThis(), onClick: vi.fn() };
	const menu = { addItem: (populate: (item: unknown) => void) => populate(item) };
	const fileMenu = workspace.on.mock.calls[0][1] as (menu: unknown, file: unknown) => void;
	fileMenu(menu, {});
	expect(item.onClick).not.toHaveBeenCalled();
	fileMenu(menu, new Folder("clicked"));
	expect(item.setTitle).toHaveBeenCalledWith("New PlantUML diagram");
	vault.getAbstractFileByPath.mockReturnValueOnce({});
	const action = item.onClick.mock.calls[0][0] as () => void;
	action();
	await vi.waitFor(() => expect(workspace.revealLeaf).toHaveBeenCalledOnce());
	expect(vault.create).toHaveBeenCalledWith("clicked/New PlantUML diagram 2.puml", expect.any(String));
});
