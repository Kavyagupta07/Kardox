import type { ConsentProviderKind, FinancialDataProvider } from "@afi/shared-types";
import { ApiError } from "../lib/errors.js";
import type { Store } from "../store/store.js";
import { ManualCsvProvider } from "./manualCsv.js";

/**
 * Routes resolve providers here and depend only on the FinancialDataProvider
 * interface. Adding an AA adapter (AA-1, LATER) means registering it here;
 * no engine or route change.
 */
export function makeProviderRegistry(store: Store, clock?: () => Date) {
  const providers: Partial<Record<ConsentProviderKind, FinancialDataProvider>> = {
    manual_csv: new ManualCsvProvider(store, clock),
  };
  return (kind: ConsentProviderKind): FinancialDataProvider => {
    const provider = providers[kind];
    if (!provider) throw new ApiError(501, "provider_unavailable", "This data provider is not available yet.");
    return provider;
  };
}

export type ProviderRegistry = ReturnType<typeof makeProviderRegistry>;
