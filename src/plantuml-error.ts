import type { SourceLocation } from "./source-location";

export interface PlantUmlError {
	message: string;
	location?: SourceLocation;
}
