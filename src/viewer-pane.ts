import type { PaneType } from "obsidian";

/** Mobile opens in the current leaf so the system back button returns through its history. */
export function viewerPane(isMobile: boolean): PaneType | false {
	return isMobile ? false : "tab";
}
