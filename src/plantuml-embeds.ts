import { Component, Platform, type App, type TFile } from "obsidian";
import { PlantUmlEmbed } from "./plantuml-embed";
import { parsePlantUmlEmbed } from "./plantuml-embed-target";
import { plantUmlExtensions } from "./plantuml-files";
import { plantUmlFileViewType } from "./plantuml-file-view";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";
import { viewerPane } from "./viewer-pane";

const embedSelector = ".internal-embed[src]";

/**
 * Replaces the generic file embed Obsidian creates for `![[x.puml]]` with a rendered diagram.
 * Uses only public API: the elements Obsidian creates are observed and decorated.
 */
export class PlantUmlEmbeds {
	private readonly mounted = new WeakMap<HTMLElement, PlantUmlEmbed>();

	constructor(
		private readonly app: App,
		private readonly renderer: PlantUmlRenderer,
		private readonly getSettings: () => RockUmlSettings,
	) {}

	static hasEmbed(element: HTMLElement): boolean {
		return element.matches(embedSelector) || element.querySelector(embedSelector) !== null;
	}

	/** Mounts diagrams for the embeds under `root` now and as Obsidian adds or rewrites them, until `owner` unloads. */
	watch(root: HTMLElement, sourcePath: () => string | undefined, owner: Component): void {
		const scan = (element: Element) => {
			if (element.matches(embedSelector)) {
				this.mount(element as HTMLElement, sourcePath(), owner);
			}
			element.querySelectorAll<HTMLElement>(embedSelector).forEach(embed => this.mount(embed, sourcePath(), owner));
		};
		const observer = new MutationObserver(records => {
			for (const record of records) {
				const target = record.target.instanceOf(Element) ? record.target : record.target.parentElement;
				const embed = target?.closest<HTMLElement>(embedSelector);
				if (embed) {
					this.mount(embed, sourcePath(), owner);
				}
				record.removedNodes.forEach(node => node.instanceOf(Element) && this.release(node, owner));
				record.addedNodes.forEach(node => node.instanceOf(Element) && scan(node));
			}
		});
		observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
		owner.register(() => observer.disconnect());
		scan(root);
	}

	private release(removed: Element, owner: Component): void {
		const embeds = removed.matches(embedSelector) ? [removed] : [];
		embeds.push(...Array.from(removed.querySelectorAll(embedSelector)));
		for (const embed of embeds) {
			const child = this.mounted.get(embed as HTMLElement);
			if (child && !embed.isConnected) {
				owner.removeChild(child);
				this.mounted.delete(embed as HTMLElement);
			}
		}
	}

	private mount(embed: HTMLElement, sourcePath: string | undefined, owner: Component): void {
		const src = embed.getAttribute("src") ?? "";
		const existing = this.mounted.get(embed);
		if (existing?.src === src && existing.container.parentElement === embed) {
			return;
		}
		existing?.unload();
		this.mounted.delete(embed);
		const target = parsePlantUmlEmbed(src, plantUmlExtensions);
		const file = target && sourcePath !== undefined ? this.app.metadataCache.getFirstLinkpathDest(target.path, sourcePath) : null;
		if (!target || !file || !plantUmlExtensions.includes(file.extension.toLowerCase())) {
			return;
		}
		const child = new PlantUmlEmbed(
			embed, src, this.app, file, target.subpath, this.renderer, opened => this.openFile(opened), this.getSettings,
		);
		this.mounted.set(embed, child);
		owner.addChild(child);
	}

	private async openFile(file: TFile): Promise<void> {
		const leaf = this.app.workspace.getLeaf(viewerPane(Platform.isMobile));
		await leaf.setViewState({ type: plantUmlFileViewType, state: { file: file.path }, active: true });
		await this.app.workspace.revealLeaf(leaf);
	}
}
