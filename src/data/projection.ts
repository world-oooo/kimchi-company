// The map is a simple equirectangular grid stretched north-south, tall enough to fill a screen.
// Everything beyond the poles and below the southern tips is open water or ice.
export const MAP_W = 4096;
export const MAP_H = 2560;
export const PX_PER_DEG_Y = 13.65;
/** Virtual latitude of the top edge. Above 90 is the ice band. */
export const TOP_EDGE_LAT = 100;

export const lonToX = (lon: number) => ((lon + 180) / 360) * MAP_W;
export const latToY = (lat: number) => (TOP_EDGE_LAT - lat) * PX_PER_DEG_Y;
export const rowToLat = (y: number) => TOP_EDGE_LAT - (y + 0.5) / PX_PER_DEG_Y;
