import { type CSSProperties, type FormEvent, useEffect, useMemo, useState } from "react";
import type { Route } from "./+types/shared";

import { useAuth } from "~/auth/AuthProvider";
import { ProtectedRouteGate } from "~/components/auth/RouteGuards";
import { MonthPicker } from "~/components/inputs/MonthPicker";
import { AuthenticatedHeader } from "~/components/navigation/AuthenticatedHeader";
import {
  acceptBudgetInvitation,
  createBudgetInvitation,
  createSharedBudgetGroup,
  declineBudgetInvitation,
  getSharedMonthlyBudgetSnapshot,
  leaveBudgetGroup,
  listBudgetGroupMembers,
  listIncomingBudgetInvitations,
  listOutgoingBudgetInvitations,
  listSharedBudgetGroups,
  listSharedMonthlyBudgets,
  removeBudgetMember,
  revokeBudgetInvitation,
  saveSharedMonthlyBudget,
  SharedBudgetConflictError,
  updateBudgetMemberRole,
  type SharedMonthlyBudgetSnapshot,
} from "~/lib/firestore-services";
import {
  calculateBudgetTotals,
  formatCurrency,
  formatMoneyInput,
  parseMoneyInput,
  type BudgetCategory,
  type MonthlyBudget,
} from "~/lib/budgets";
import type { BudgetGroupSummary } from "~/lib/firestore-services/budget-groups.client";
import type { BudgetInvitation, BudgetMember } from "~/models/firestore";
import { toAuthErrorMessage } from "~/lib/auth-errors";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Shared budgets | Team Budget" },
    { name: "description", content: "Create shared budgets and collaborate with your group." },
  ];
}

interface EditableCategory {
  id: string;
  name: string;
  amount: string;
}

interface MonthDraftSnapshot {
  month: string;
  income: string;
  categories: EditableCategory[];
  revision: number;
}

const ALLOCATION_PALETTE = ["#397e66", "#dfaa55", "#7893a8", "#c87961", "#8275a8", "#7d9c64"];

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(month: string, offset: number): string {
  const [year, value] = month.split("-").map(Number);
  const next = new Date(year, value - 1 + offset, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return "";
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function newId(): string {
  return crypto.randomUUID();
}

export default function SharedBudgetsRoute() {
  const { user, sendVerificationEmail, refreshEmailVerification } = useAuth();
  const [groups, setGroups] = useState<BudgetGroupSummary[]>([]);
  const [incoming, setIncoming] = useState<BudgetInvitation[]>([]);
  const [outgoing, setOutgoing] = useState<BudgetInvitation[]>([]);
  const [members, setMembers] = useState<Array<BudgetMember & { uid: string }>>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [month, setMonth] = useState("");
  const [income, setIncome] = useState("0.00");
  const [categories, setCategories] = useState<EditableCategory[]>([]);
  const [savedBudgets, setSavedBudgets] = useState<MonthlyBudget[]>([]);
  const [revision, setRevision] = useState(0);
  const [loadedSnapshot, setLoadedSnapshot] = useState<MonthDraftSnapshot | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [reloadBudgetKey, setReloadBudgetKey] = useState(0);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);

  async function refreshGroups() {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [nextGroups, nextIncoming, nextOutgoing] = await Promise.all([
        listSharedBudgetGroups(user.uid),
        listIncomingBudgetInvitations(user.email, user.emailVerified),
        listOutgoingBudgetInvitations(user.uid),
      ]);
      setGroups(nextGroups);
      setIncoming(nextIncoming);
      setOutgoing(nextOutgoing);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load shared budgets.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshGroups();
  }, [user?.uid, user?.email]);

  useEffect(() => {
    setMonth(currentMonth());
  }, []);

  useEffect(() => {
    if (!selectedGroupId || !user) {
      setMembers([]);
      return;
    }

    let cancelled = false;
    void listBudgetGroupMembers(selectedGroupId)
      .then((nextMembers) => {
        if (!cancelled) setMembers(nextMembers);
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load members.");
      });

    return () => {
      cancelled = true;
    };
  }, [selectedGroupId, busy, user]);

  useEffect(() => {
    if (!selectedGroupId || !month) return;

    let cancelled = false;
    setError("");

    void Promise.all([
      getSharedMonthlyBudgetSnapshot(selectedGroupId, month),
      listSharedMonthlyBudgets(selectedGroupId),
    ])
      .then(([snapshot, budgets]) => {
        if (cancelled) return;
        const nextIncome = snapshot ? formatMoneyInput(snapshot.budget.totalIncomeCents) : "0.00";
        const nextCategories = snapshot
          ? snapshot.categories.map((category) => ({
              id: category.categoryId,
              name: category.name,
              amount: formatMoneyInput(category.plannedAmountCents),
            }))
          : [];
        const nextRevision = snapshot?.budget.revision ?? 0;

        setIncome(nextIncome);
        setCategories(nextCategories);
        setRevision(nextRevision);
        setLoadedSnapshot({
          month,
          income: nextIncome,
          categories: nextCategories,
          revision: nextRevision,
        });
        setSavedBudgets(
          budgets.map((budget) => ({
            month: budget.monthId,
            incomeCents: budget.totalIncomeCents,
            categories: [],
            updatedAt: budget.updatedAt.toDate().toISOString(),
          }))
        );
        setSaveMessage("");
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not load shared budget.");
      });

    return () => {
      cancelled = true;
    };
  }, [selectedGroupId, month, reloadBudgetKey]);

  const selectedGroup = groups.find(({ group }) => group.groupId === selectedGroupId) ?? null;
  const isOwner = selectedGroup?.membership.role === "owner";
  const canEdit = selectedGroup?.membership.role === "owner" || selectedGroup?.membership.role === "editor";

  const incomeCents = parseMoneyInput(income);
  const parsedCategories = useMemo(
    () => categories.map((category) => ({ ...category, amountCents: parseMoneyInput(category.amount) })),
    [categories]
  );
  const budgetCategories: Array<{ id: string; name: string; amountCents: number }> | null =
    parsedCategories.every((category) => category.amountCents !== null)
      ? parsedCategories.map((category) => ({
          id: category.id,
          name: category.name.trim(),
          amountCents: category.amountCents as number,
        }))
      : null;

  const totals =
    incomeCents !== null && budgetCategories
      ? calculateBudgetTotals(incomeCents, budgetCategories)
      : null;

  const allocationGradient = useMemo(() => {
    if (!budgetCategories?.length) return "conic-gradient(#e8ebe6 0% 100%)";
    const total = budgetCategories.reduce((sum, category) => sum + category.amountCents, 0);
    if (!total) return "conic-gradient(#e8ebe6 0% 100%)";

    let start = 0;
    return `conic-gradient(${budgetCategories.map((category, index) => {
      const end = start + (category.amountCents / total) * 100;
      const segment = `${ALLOCATION_PALETTE[index % ALLOCATION_PALETTE.length]} ${start}% ${end}%`;
      start = end;
      return segment;
    }).join(", ")})`;
  }, [budgetCategories]);

  const hasUnsavedChanges = useMemo(() => {
    if (!loadedSnapshot) return false;
    return (
      loadedSnapshot.month !== month ||
      loadedSnapshot.income !== income ||
      loadedSnapshot.categories.length !== categories.length ||
      loadedSnapshot.categories.some((category, index) => {
        const candidate = categories[index];
        return candidate?.id !== category.id || candidate.name !== category.name || candidate.amount !== category.amount;
      })
    );
  }, [categories, income, loadedSnapshot, month]);

  function requestMonthChange(nextMonth: string) {
    if (!nextMonth || nextMonth === month) return;
    if (hasUnsavedChanges) {
      if (!window.confirm("You have unsaved shared-budget changes. Switch months and discard those edits?")) return;
    }
    setMonth(nextMonth);
  }

  async function handleCreateGroup(event: FormEvent) {
    event.preventDefault();
    if (!user || !newGroupName.trim()) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const group = await createSharedBudgetGroup(user.uid, newGroupName);
      setNewGroupName("");
      setMessage(`Created ${group.name}.`);
      await refreshGroups();
      setSelectedGroupId(group.groupId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create shared group.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept(invitation: BudgetInvitation) {
    if (!user) return;
    setBusy(true);
    setError("");
    try {
      await acceptBudgetInvitation({ invitationId: invitation.invitationId, uid: user.uid, email: user.email, displayName: user.displayName ?? undefined });
      setMessage("Invitation accepted.");
      await refreshGroups();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not accept invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDecline(invitation: BudgetInvitation) {
    if (!user) return;
    setBusy(true);
    setError("");
    try {
      await declineBudgetInvitation(invitation.invitationId, user.uid, user.email);
      setMessage("Invitation declined.");
      await refreshGroups();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not decline invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function handleInvite(event: FormEvent) {
    event.preventDefault();
    if (!user || !selectedGroupId || !inviteEmail.trim()) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await createBudgetInvitation({
        groupId: selectedGroupId,
        invitedEmail: inviteEmail,
        role: inviteRole,
        invitedByUid: user.uid,
      });
      setInviteEmail("");
      setMessage("Invitation sent.");
      await refreshGroups();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function saveSharedBudget() {
    if (!user || !selectedGroupId || !canEdit || incomeCents === null || !budgetCategories) return;
    setIsSaving(true);
    setError("");
    setSaveMessage("");
    try {
      await saveSharedMonthlyBudget({
        groupId: selectedGroupId,
        monthId: month,
        incomeCents,
        categories: budgetCategories,
        baseRevision: revision,
        uid: user.uid,
      });
      setSaveMessage("Shared budget saved.");
      setReloadBudgetKey((key) => key + 1);
    } catch (caught) {
      if (caught instanceof SharedBudgetConflictError) {
        setError(caught.message);
      } else {
        setError(caught instanceof Error ? caught.message : "Could not save shared budget.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  function addCategory(event: FormEvent) {
    event.preventDefault();
    if (!newCategoryName.trim() || !canEdit) return;
    setCategories((existing) => [...existing, { id: newId(), name: newCategoryName.trim(), amount: "0.00" }]);
    setNewCategoryName("");
  }

  async function leaveGroup() {
    if (!user || !selectedGroupId) return;
    if (!window.confirm("Leave this shared budget group? You will lose future access.")) return;
    setBusy(true);
    setError("");
    try {
      await leaveBudgetGroup(selectedGroupId, user.uid);
      setSelectedGroupId("");
      setMessage("You left the shared budget group.");
      await refreshGroups();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not leave group.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProtectedRouteGate>
      <main className="app-shell">
        <AuthenticatedHeader />

        <section className="page-heading" aria-labelledby="shared-title">
          <div>
            <p className="eyebrow">SHARED PLANS</p>
            <h1 id="shared-title">Shared budgets</h1>
            <p className="page-description">Plan and save monthly budgets together.</p>
          </div>
        </section>

        {error ? <div className="notice notice-error" role="alert">{error}</div> : null}
        {message ? <p className="success-message" role="status">{message}</p> : null}
        {verificationMessage ? <p className="success-message" role="status">{verificationMessage}</p> : null}

        {user && !user.emailVerified ? (
          <div className="notice verification-notice" role="status">
            <span>Verify your email to accept shared-budget invitations.</span>
            <div className="verification-actions">
              <button
                type="button"
                className="month-control-button"
                onClick={async () => {
                  if (verificationPending) return;
                  setVerificationPending(true);
                  setError("");
                  try {
                    await sendVerificationEmail();
                    setVerificationMessage("Verification email sent. Check your inbox, then refresh verification.");
                    window.setTimeout(() => setVerificationPending(false), 60_000);
                  } catch (caught) {
                    setVerificationPending(false);
                    const authMessage = caught instanceof Error ? caught.message : "Could not send verification email.";
                    setError(authMessage.includes("too-many-requests")
                      ? "Please wait before requesting another verification email."
                      : authMessage);
                  }
                }}
                disabled={verificationPending}
              >
                {verificationPending ? "Email sent — wait 60s" : "Send verification email"}
              </button>
              <button
                type="button"
                className="month-control-button"
                onClick={async () => {
                  try {
                    const verified = await refreshEmailVerification();
                    setVerificationMessage(verified ? "Your email is now verified." : "Email is still unverified. Check your inbox and try again.");
                  } catch (caught) {
                    setError(caught instanceof Error ? caught.message : "Could not refresh verification status.");
                  }
                }}
              >
                Refresh status
              </button>
            </div>
          </div>
        ) : null}

        <section className="shared-grid">
          <aside className="shared-sidebar">
            <div className="workspace-heading shared-section-heading">
              <div>
                <p className="eyebrow">YOUR GROUPS</p>
                <h2>Shared groups</h2>
              </div>
            </div>

            {loading ? <p className="summary-caption">Loading groups…</p> : null}
            {!loading && groups.length === 0 ? (
              <p className="summary-caption">No shared groups yet.</p>
            ) : null}

            <div className="shared-group-list">
              {groups.map(({ group, membership }) => (
                <button
                  type="button"
                  key={group.groupId}
                  className={`shared-group-card ${selectedGroupId === group.groupId ? "is-selected" : ""}`}
                  onClick={() => setSelectedGroupId(group.groupId)}
                >
                  <span className="shared-group-name">{group.name}</span>
                  <span className="shared-group-role">{membership.role}</span>
                </button>
              ))}
            </div>

            <form className="shared-create-form" onSubmit={handleCreateGroup}>
              <label htmlFor="shared-group-name">Create a shared group</label>
              <input
                id="shared-group-name"
                value={newGroupName}
                onChange={(event) => setNewGroupName(event.target.value)}
                placeholder="Household, trip, or team"
                disabled={busy}
              />
              <button className="save-button" type="submit" disabled={busy || !newGroupName.trim()}>
                Create group
              </button>
            </form>

            {incoming.length > 0 ? (
              <div className="shared-invitations">
                <p className="eyebrow">INVITATIONS</p>
                {incoming.map((invitation) => (
                  <div className="shared-invite-card" key={invitation.invitationId}>
                    <span>{invitation.groupName ?? "Shared Budget"}</span>
                    <span className="shared-group-role">{invitation.role}</span>
                    <div className="shared-inline-actions">
                      <button type="button" className="save-button" onClick={() => handleAccept(invitation)} disabled={busy}>Accept</button>
                      <button type="button" className="month-control-button" onClick={() => handleDecline(invitation)} disabled={busy}>Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {outgoing.length > 0 ? (
              <div className="shared-invitations">
                <p className="eyebrow">PENDING SENT</p>
                {outgoing.map((invitation) => (
                  <div className="shared-invite-card" key={invitation.invitationId}>
                    <span>{invitation.invitedEmail}</span>
                    <span className="shared-group-role">{invitation.role}</span>
                    <button
                      type="button"
                      className="month-control-button"
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await revokeBudgetInvitation(invitation.invitationId);
                          await refreshGroups();
                        } catch (caught) {
                          setError(caught instanceof Error ? caught.message : "Could not revoke invitation.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                      disabled={busy}
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </aside>

          <section className="shared-workspace">
            {!selectedGroup ? (
              <div className="empty-state">
                <span className="empty-state-icon" aria-hidden="true">+</span>
                <h3>Select or create a shared group</h3>
                <p>Its monthly budget and member controls will appear here.</p>
              </div>
            ) : (
              <>
                <div className="workspace-heading shared-budget-heading">
                  <div>
                    <p className="eyebrow">{monthLabel(month).toUpperCase()}</p>
                    <h2>{selectedGroup.group.name}</h2>
                  </div>
                  <MonthPicker
                    id="shared-budget-month"
                    label="Budget month"
                    value={month}
                    onChange={requestMonthChange}
                    disabled={isSaving}
                  />
                </div>

                {isOwner ? (
                  <form className="shared-invite-form" onSubmit={handleInvite}>
                    <input
                      value={inviteEmail}
                      onChange={(event) => setInviteEmail(event.target.value)}
                      placeholder="Registered user's email"
                      type="email"
                      disabled={busy}
                    />
                    <select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as "editor" | "viewer")} disabled={busy}>
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button className="save-button" type="submit" disabled={busy || !inviteEmail.trim()}>
                      Invite
                    </button>
                  </form>
                ) : null}

                <section className="shared-members" aria-label="Group members">
                  <h3>Members</h3>
                  {members.map((member) => (
                    <div className="shared-member-row" key={member.uid}>
                      <span>{member.displayName ?? (member.role === "owner" ? "Group owner" : "Shared member")}</span>
                      {isOwner && member.role !== "owner" ? (
                        <>
                          <select
                            value={member.role}
                            onChange={async (event) => {
                              const role = event.target.value as "editor" | "viewer";
                              setBusy(true);
                              try {
                                await updateBudgetMemberRole(selectedGroupId, member.uid, role);
                                await listBudgetGroupMembers(selectedGroupId).then(setMembers);
                              } catch (caught) {
                                setError(caught instanceof Error ? caught.message : "Could not update role.");
                              } finally {
                                setBusy(false);
                              }
                            }}
                            disabled={busy}
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <button
                            type="button"
                            className="remove-button"
                            onClick={async () => {
                              if (!window.confirm("Remove this member?")) return;
                              setBusy(true);
                              try {
                                await removeBudgetMember(selectedGroupId, member.uid);
                                setMembers((existing) => existing.filter((item) => item.uid !== member.uid));
                              } catch (caught) {
                                setError(caught instanceof Error ? caught.message : "Could not remove member.");
                              } finally {
                                setBusy(false);
                              }
                            }}
                            disabled={busy}
                            aria-label="Remove member"
                          >×</button>
                        </>
                      ) : (
                        <span className="shared-group-role">{member.role}</span>
                      )}
                    </div>
                  ))}
                </section>

                <div className="month-controls" aria-label="Month navigation">
                  <button type="button" className="month-control-button" onClick={() => requestMonthChange(shiftMonth(month || currentMonth(), -1))} disabled={isSaving}>Previous month</button>
                  <button type="button" className="month-control-button" onClick={() => requestMonthChange(shiftMonth(month || currentMonth(), 1))} disabled={isSaving}>Next month</button>
                </div>

                <section className="summary-grid shared-summary" aria-label="Shared budget summary">
                  <article className="summary-card income-card">
                    <div className="summary-card-heading"><label htmlFor="shared-income">Monthly income</label></div>
                    <div className="money-input-wrap">
                      <span>$</span>
                      <input
                        id="shared-income"
                        inputMode="decimal"
                        value={income}
                        onChange={(event) => setIncome(event.target.value)}
                        disabled={!canEdit || isSaving}
                      />
                    </div>
                  </article>
                  <article className="summary-card">
                    <div className="summary-card-heading"><span>Assigned</span></div>
                    <strong className="summary-amount">{totals ? formatCurrency(totals.assignedCents) : "—"}</strong>
                  </article>
                  <article className={`summary-card balance-card ${totals?.status ?? ""}`}>
                    <div className="summary-card-heading"><span>{totals?.status === "over-budget" ? "Over by" : "Remaining"}</span></div>
                    <strong className="summary-amount">{totals ? formatCurrency(Math.abs(totals.remainingCents)) : "—"}</strong>
                  </article>
                </section>

                <section className="budget-layout shared-budget-layout">
                  <section className="budget-workspace">
                    <div className="workspace-heading"><h2>Budget categories</h2></div>
                    <div className="category-list">
                      {categories.map((category, index) => (
                        <div className="category-row" key={category.id}>
                          <span className="category-number">{String(index + 1).padStart(2, "0")}</span>
                          <label className="category-name-label">
                            <span className="sr-only">Category name</span>
                            <input
                              value={category.name}
                              onChange={(event) => setCategories((existing) => existing.map((item) => item.id === category.id ? { ...item, name: event.target.value } : item))}
                              disabled={!canEdit || isSaving}
                            />
                          </label>
                          <label className="category-amount-label">
                            <span>$</span>
                            <input
                              inputMode="decimal"
                              value={category.amount}
                              onChange={(event) => setCategories((existing) => existing.map((item) => item.id === category.id ? { ...item, amount: event.target.value } : item))}
                              disabled={!canEdit || isSaving}
                            />
                          </label>
                          <button
                            type="button"
                            className="remove-button"
                            onClick={() => setCategories((existing) => existing.filter((item) => item.id !== category.id))}
                            disabled={!canEdit || isSaving}
                            aria-label={`Remove ${category.name}`}
                          >×</button>
                        </div>
                      ))}
                    </div>

                    {canEdit ? (
                      <form className="add-category-form" onSubmit={addCategory}>
                        <input
                          value={newCategoryName}
                          onChange={(event) => setNewCategoryName(event.target.value)}
                          placeholder="Add a category"
                          disabled={isSaving}
                        />
                        <button className="add-button" type="submit" disabled={isSaving || !newCategoryName.trim()}><span>+</span> Add category</button>
                      </form>
                    ) : null}

                    {saveMessage ? <p className="success-message" role="status">{saveMessage}</p> : null}
                    {canEdit ? (
                      <div className="workspace-footer">
                        <div className="saved-budgets">
                          <label htmlFor="shared-saved-month">Open a saved month</label>
                          <select id="shared-saved-month" value={savedBudgets.some((budget) => budget.month === month) ? month : ""} onChange={(event) => event.target.value && requestMonthChange(event.target.value)}>
                            <option value="">Choose a month</option>
                            {savedBudgets.map((budget) => (
                              <option key={budget.month} value={budget.month}>{monthLabel(budget.month)}</option>
                            ))}
                          </select>
                        </div>
                        <button type="button" className="save-button" onClick={saveSharedBudget} disabled={isSaving || incomeCents === null || !budgetCategories}>Save shared budget</button>
                      </div>
                    ) : (
                      <p className="summary-caption">Viewer access: this shared budget is read-only.</p>
                    )}
                  </section>

                  <aside className="insights-panel">
                    <div className="panel-heading"><h2>Allocation</h2></div>
                    <div className="allocation-ring-wrap">
                      <div className="allocation-ring" style={{ background: allocationGradient } as CSSProperties} />
                      <div className="allocation-list">
                        {(budgetCategories ?? []).map((category, index) => (
                          <div className="allocation-row" key={category.id}>
                            <span className="allocation-label">
                              <span
                                className="allocation-dot"
                                style={{ background: ALLOCATION_PALETTE[index % ALLOCATION_PALETTE.length] } as CSSProperties}
                                aria-hidden="true"
                              />
                              {category.name}
                            </span>
                          </div>
                        ))}
                        {!budgetCategories?.length ? <p className="summary-caption">Add categories to view allocation.</p> : null}
                      </div>
                    </div>
                  </aside>
                </section>
              </>
            )}
          </section>
        </section>
      </main>
    </ProtectedRouteGate>
  );
}
