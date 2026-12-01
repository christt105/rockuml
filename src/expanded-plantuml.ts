import type { SourceLocation } from "./source-location";

/** PlantUML text with its local includes expanded, and where each line of it came from. */
export interface ExpandedPlantUml {
	text: string;
	origins: SourceLocation[];
}
