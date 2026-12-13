import { type App, Notice, Platform } from "obsidian";
import { downloadBlob } from "./diagram-export";
import { exportSavedText } from "./export-saved-text";
import { viewerPane } from "./viewer-pane";

export async function deliverExport(app: App, blob: Blob, name: string, sourcePath: string, doc: Document): Promise<void> {
	if (!Platform.isMobile) {
		downloadBlob(blob, name, doc);
		return;
	}
	const path = await app.fileManager.getAvailablePathForAttachment(name, sourcePath);
	const file = await app.vault.createBinary(path, await blob.arrayBuffer());
	const notice = new Notice(exportSavedText(file.path), 8000);
	notice.messageEl.addClass("mod-clickable");
	notice.messageEl.addEventListener("click", () => {
		notice.hide();
		void app.workspace.getLeaf(viewerPane(Platform.isMobile)).openFile(file);
	});
}
