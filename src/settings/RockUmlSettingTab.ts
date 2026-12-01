import { PluginSettingTab, type Setting, type SettingDefinitionItem } from "obsidian";
import { checkPlantUmlServer } from "../plantuml-server-check";
import type { RockUmlSettings } from "./rockuml-settings";

export class RockUmlSettingTab extends PluginSettingTab {
	private clearConnectionTest?: () => void;

	override setControlValue(key: string, value: unknown): void | Promise<void> {
		if (key === "plantUmlServerUrl" && value !== this.getControlValue(key)) {
			this.clearConnectionTest?.();
		}
		return super.setControlValue(key, value);
	}

	override getSettingDefinitions(): SettingDefinitionItem<keyof RockUmlSettings>[] {
		return [
			{
				type: "group",
				items: [
					{
						name: "Export theme",
						desc: "Color theme for SVG and PNG exports.",
						control: {
							type: "dropdown",
							key: "exportTheme",
							options: { note: "As in the note", light: "Light", dark: "Dark" },
						},
					},
					{
						name: "Export background",
						desc: "Use a transparent background or fill it with the export theme's background color.",
						control: {
							type: "dropdown",
							key: "exportBackground",
							options: { transparent: "Transparent", solid: "Solid" },
						},
					},
				],
			},
			{
				type: "group",
				heading: "PlantUML",
				items: [
					{
						name: "PlantUML server URL",
						desc: "HTTP or HTTPS base URL. RockUML sends diagram source to this server. Reopen the note or viewer after changing it.",
						control: { type: "text", key: "plantUmlServerUrl", placeholder: "http://localhost:8080/plantuml" },
					},
					{
						name: "Test connection",
						render: setting => this.renderConnectionTest(setting),
					},
				],
			},
		];
	}

	private renderConnectionTest(setting: Setting): () => void {
		const status = setting.descEl.createDiv({ attr: { role: "status" } });
		let generation = 0;
		setting.addButton(button => {
			button.setButtonText("Test");
			button.buttonEl.setAttribute("aria-label", "Test PlantUML connection");
			this.clearConnectionTest = () => {
				generation++;
				status.textContent = "";
				button.setDisabled(false);
			};
			button.onClick(async () => {
				const current = ++generation;
				const serverUrl = this.getControlValue("plantUmlServerUrl");
				button.setDisabled(true);
				status.textContent = "Testing connection…";
				const result = await checkPlantUmlServer(typeof serverUrl === "string" ? serverUrl : "", status.ownerDocument);
				if (current === generation) {
					status.textContent = result;
					button.setDisabled(false);
				}
			});
		});
		const reset = this.clearConnectionTest;
		return () => {
			generation++;
			if (this.clearConnectionTest === reset) {
				this.clearConnectionTest = undefined;
			}
		};
	}
}
