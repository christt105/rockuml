import { Component, type Vault } from "obsidian";
import type { ExpandedPlantUml } from "./expanded-plantuml";
import { expandPlantUmlIncludesWithOrigins } from "./plantuml-includes";

export class VaultPlantUmlIncludes extends Component {
	private paths = new Set<string>();
	private pending?: Set<string>;

	constructor(private readonly vault: Vault, private readonly refresh: () => void) {
		super();
	}

	override onload(): void {
		this.registerEvent(this.vault.on("modify", file => {
			if (this.paths.has(file.path) || this.pending?.has(file.path)) {
				this.refresh();
			}
		}));
	}

	clear(): void {
		this.paths.clear();
		this.pending = undefined;
	}

	async expand(source: string, sourcePath: string): Promise<ExpandedPlantUml> {
		const paths = new Set<string>();
		this.pending = paths;
		try {
			return await expandPlantUmlIncludesWithOrigins(source, sourcePath, async path => {
				paths.add(path);
				const file = this.vault.getFileByPath(path);
				return file ? this.vault.cachedRead(file) : undefined;
			});
		} finally {
			if (this.pending === paths) {
				this.paths = paths;
				this.pending = undefined;
			}
		}
	}
}
