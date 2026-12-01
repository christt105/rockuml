import { Notice, TFolder, type Plugin } from "obsidian";
import { PlantUmlFileView, plantUmlFileViewType } from "./plantuml-file-view";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";

export const plantUmlExtensions = ["puml", "plantuml", "pu", "iuml"];
const title = "New PlantUML diagram";
const template = "@startuml\nAlice -> Bob: Hello\n@enduml\n";

export function registerPlantUmlFiles(
	plugin: Plugin, renderer: PlantUmlRenderer, getSettings: () => RockUmlSettings,
): void {
	const { app } = plugin;
	plugin.registerView(plantUmlFileViewType, leaf => new PlantUmlFileView(leaf, renderer, getSettings));
	const occupied = [];
	for (const extension of plantUmlExtensions) {
		try {
			plugin.registerExtensions([extension], plantUmlFileViewType);
		} catch {
			occupied.push(`.${extension}`);
		}
	}
	if (occupied.length) {
		new Notice(`RockUML could not register ${occupied.join(", ")}. Disable the PlantUML plugin or any other plugin that owns these extensions, then reload RockUML.`, 0);
	}

	const create = async (folder: TFolder) => {
		const directory = folder.isRoot() ? "" : `${folder.path}/`;
		let path = `${directory}New PlantUML diagram.puml`;
		for (let number = 2; app.vault.getAbstractFileByPath(path); number++) {
			path = `${directory}New PlantUML diagram ${number}.puml`;
		}
		const file = await app.vault.create(path, template);
		const leaf = app.workspace.getLeaf("tab");
		await leaf.setViewState({ type: plantUmlFileViewType, state: { file: file.path }, active: true });
		await app.workspace.revealLeaf(leaf);
	};
	const run = (folder: TFolder) => {
		void create(folder).catch((error: unknown) => {
			new Notice(error instanceof Error ? error.message : "Could not create the PlantUML diagram.");
		});
	};
	plugin.addCommand({
		id: "new-plantuml-diagram",
		name: title,
		callback: () => run(app.workspace.getActiveFile()?.parent ?? app.vault.getRoot()),
	});
	plugin.registerEvent(app.workspace.on("file-menu", (menu, file) => {
		if (file instanceof TFolder) {
			menu.addItem(item => item.setTitle(title).setIcon("workflow").onClick(() => run(file)));
		}
	}));
}
