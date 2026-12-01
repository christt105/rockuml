import { Notice } from "obsidian";
import { pngProgressText } from "./png-progress-text";

export interface PngProgressNotice {
	signal: AbortSignal;
	update: (fraction: number) => void;
	close: () => void;
}

export function pngProgressNotice(): PngProgressNotice {
	const controller = new AbortController();
	const notice = new Notice("", 0);
	notice.messageEl.empty();
	const text = notice.messageEl.createSpan({ text: pngProgressText(0) });
	const cancel = notice.messageEl.createEl("button", { text: "Cancel", attr: { type: "button" } });
	cancel.addClass("rockuml-notice-button");
	cancel.addEventListener("click", () => {
		controller.abort();
		notice.hide();
	});
	return {
		signal: controller.signal,
		update: fraction => text.setText(pngProgressText(fraction)),
		close: () => notice.hide(),
	};
}
