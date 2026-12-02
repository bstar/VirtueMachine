/** D_0357: the date line's wind names, by WindDir + 1 (-1 calm, 0..7 from N round to NW). */
export const U6_WIND_NAMES = ["C ", "N ", "NE", "E ", "SE", "S ", "SW", "W ", "NW"] as const;

/** D_0357[WindDir + 1], calm for anything but the nine winds. */
export function u6WindNameRuntime(wind: unknown): string {
  const dir = Number(wind);
  return U6_WIND_NAMES[Number.isInteger(dir) && dir >= -1 && dir <= 7 ? dir + 1 : 0];
}

/**
 * The line C_0A33_1355 prints at character (2, 21), above the verb strip:
 * DateMsg "%2d-%02d-%04d Wind:%2s" with month, day, year and the wind.
 */
export function u6DateLineRuntime(clock: { date_m: unknown; date_d: unknown; date_y: unknown; wind_dir: unknown }): string {
  const month = String(Number(clock.date_m) >>> 0).padStart(2, " ");
  const day = String(Number(clock.date_d) >>> 0).padStart(2, "0");
  const year = String(Number(clock.date_y) >>> 0).padStart(4, "0");
  return `${month}-${day}-${year} Wind:${u6WindNameRuntime(clock.wind_dir)}`;
}
