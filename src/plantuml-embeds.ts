import { Component, Platform, type App, type TFile } from "obsidian";
import { PlantUmlEmbed } from "./plantuml-embed";
import { parsePlantUmlEmbed } from "./plantuml-embed-target";
import { plantUmlExtensions } from "./plantuml-files";
import { plantUmlFileViewType } from "./plantuml-file-view";
import type { PlantUmlRenderer } from "./plantuml-renderer";
import type { RockUmlSettings } from "./settings/rockuml-settings";
import { viewerPane } from "./viewer-pane";

const embedSelector = ".internal-embed[src]";

function isElement(node: Node): node is Element {
	return node.nodeType === Node.ELEMENT_NODE;
}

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

	/**
	 * Mounts diagrams for the embeds under `root` now and as Obsidian adds or rewrites them, until `owner` unloads.
	 * Resolves once the embeds found now have rendered for the first time.
	 */
	watch(root: HTMLElement, sourcePath: () => string | undefined, owner: Component): Promise<void> {
		const scan = (element: Element) => {
			const embeds = Array.from(element.querySelectorAll<HTMLElement>(embedSelector));
			if (element.matches(embedSelector)) {
				embeds.unshift(element as HTMLElement);
			}
			return embeds.map(embed => this.mount(embed, sourcePath(), owner));
		};
		const observer = new MutationObserver(records => {
			for (const record of records) {
				const target = isElement(record.target) ? record.target : record.target.parentElement;
				const embed = target?.closest<HTMLElement>(embedSelector);
				if (embed) {
					this.mount(embed, sourcePath(), owner);
				}
				record.removedNodes.forEach(node => isElement(node) && this.release(node, owner));
				record.addedNodes.forEach(node => isElement(node) && scan(node));
			}
		});
		observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
		owner.register(() => observer.disconnect());
		const rendered = scan(root).flatMap(embed => embed ? [embed.firstRender] : []);
		return Promise.all(rendered).then(() => undefined);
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

	private mount(embed: HTMLElement, sourcePath: string | undefined, owner: Component): PlantUmlEmbed | undefined {
		const src = embed.getAttribute("src") ?? "";
		const existing = this.mounted.get(embed);
		if (existing?.src === src && existing.container.parentElement === embed) {
			return existing;
		}
		existing?.unload();
		this.mounted.delete(embed);
		const target = parsePlantUmlEmbed(src, plantUmlExtensions);
		const file = target && sourcePath !== undefined ? this.app.metadataCache.getFirstLinkpathDest(target.path, sourcePath) : null;
		if (!target || !file || !plantUmlExtensions.includes(file.extension.toLowerCase())) {
			return undefined;
		}
		const child = new PlantUmlEmbed(
			embed, src, this.app, file, target.subpath, this.renderer, opened => this.openFile(opened), this.getSettings,
		);
		this.mounted.set(embed, child);
		owner.addChild(child);
		return child;
	}

	private async openFile(file: TFile): Promise<void> {
		const leaf = this.app.workspace.getLeaf(viewerPane(Platform.isMobile));
		await leaf.setViewState({ type: plantUmlFileViewType, state: { file: file.path }, active: true });
		await this.app.workspace.revealLeaf(leaf);
	}
}
