interface ServiceAccount {
  account_id: string;
  account_user_id: string;
  account_user_role: string;
  structure: "personal" | "workspace";
  plan_type: string;
  is_zdr: boolean;
  is_deactivated?: boolean | null;
  name?: unknown;
}
interface ServiceAccountEntry {
  account: ServiceAccount;
  can_access_with_session?: boolean | null;
  features?: unknown;
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** Select from either the raw accounts/check map or the live /wham/accounts/check flat array. */
export function selectedServiceAccount(body: unknown, accountId: string): ServiceAccountEntry {
  const invalid = () => Error("账号成员信息不完整或与当前账号不符。");
  if (!accountId || !object(body) || !Array.isArray(body.account_ordering)
    || body.account_ordering.some(id => typeof id !== "string" || !id)
    || new Set(body.account_ordering).size !== body.account_ordering.length
    || !body.account_ordering.includes(accountId)) throw invalid();
  if (object(body.accounts)) {
    if (!Object.hasOwn(body.accounts, accountId)) throw invalid();
    const entry = body.accounts[accountId];
    if (!object(entry) || !object(entry.account)) throw invalid();
    const account = entry.account;
    if (account.account_id !== accountId
      || ["account_user_id", "account_user_role", "plan_type"].some(key => typeof account[key] !== "string" || !account[key])
      || !["personal", "workspace"].includes(account.structure as string) || typeof account.is_zdr !== "boolean"
      || (entry.can_access_with_session != null && typeof entry.can_access_with_session !== "boolean")
      || (account.is_deactivated != null && typeof account.is_deactivated !== "boolean")) throw invalid();
    return entry as unknown as ServiceAccountEntry;
  }
  if (!Array.isArray(body.accounts)) throw invalid();
  const seen = new Set<string>();
  let matched: Record<string, unknown> | null = null;
  for (const row of body.accounts) {
    if (!object(row)) throw invalid();
    const rowId = typeof row.id === "string" && row.id ? row.id : null;
    if (!rowId || seen.has(rowId)) throw invalid();
    seen.add(rowId);
    if (rowId === accountId) matched = row;
  }
  if (!matched
    || ["account_user_id", "account_user_role", "plan_type"].some(key => typeof matched[key] !== "string" || !matched[key])
    || !["personal", "workspace"].includes(matched.structure as string) || typeof matched.is_zdr !== "boolean"
    || (matched.can_access_with_session != null && typeof matched.can_access_with_session !== "boolean")
    || (matched.is_deactivated != null && typeof matched.is_deactivated !== "boolean")) throw invalid();
  return {
    account: {
      account_id: accountId,
      account_user_id: matched.account_user_id as string,
      account_user_role: matched.account_user_role as string,
      structure: matched.structure as "personal" | "workspace",
      plan_type: matched.plan_type as string,
      is_zdr: matched.is_zdr as boolean,
      is_deactivated: matched.is_deactivated as boolean | null | undefined,
      name: matched.name,
    },
    can_access_with_session: matched.can_access_with_session as boolean | null | undefined,
    features: matched.features,
  };
}
