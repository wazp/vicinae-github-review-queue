import { getPreferenceValues } from "@vicinae/api";

export type SortOrder =
  | "updated-desc"
  | "updated-asc"
  | "created-desc"
  | "created-asc";

export interface Preferences {
  ghPath: string;
  sortOrder: SortOrder;
  showDrafts: boolean;
  directRequestsOnly: boolean;
  groupByRepository: boolean;
  extraQualifiers: string;
}

const DEFAULT_GH_PATH = "/usr/bin/gh";
const SORT_ORDERS: SortOrder[] = [
  "updated-desc",
  "updated-asc",
  "created-desc",
  "created-asc",
];

/**
 * Reads preferences and normalizes them, since unset textfields may arrive
 * as an empty string or undefined.
 */
export function getPreferences(): Preferences {
  const raw = getPreferenceValues<Partial<Preferences>>();

  return {
    ghPath: raw.ghPath?.trim() || DEFAULT_GH_PATH,
    sortOrder: SORT_ORDERS.includes(raw.sortOrder as SortOrder)
      ? (raw.sortOrder as SortOrder)
      : "updated-desc",
    showDrafts: raw.showDrafts ?? true,
    directRequestsOnly: raw.directRequestsOnly ?? false,
    groupByRepository: raw.groupByRepository ?? false,
    extraQualifiers: raw.extraQualifiers?.trim() ?? "",
  };
}
