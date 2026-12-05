import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../lib/auth.jsx";
import { useData } from "../lib/data.jsx";
import { friendlyDbError } from "../lib/inbox.jsx";
import { deletePhoto, photoUrl } from "../lib/photos.js";
import { KIND_LABEL, REASON_LABEL } from "../lib/reports.js";
import { Chip } from "../components/Controls.jsx";
import BackButton from "../components/BackButton.jsx";
import NotFound from "./NotFound.jsx";
import { ClaimsTab, PioneersTab } from "../components/AdminPioneers.jsx";
import { useTitle } from "../lib/useTitle.js";

const ACTION_LABEL = {
  dismiss: "Dismissed",
  resolve: "Closed without action",
  suspend: "Player suspended",
  cancel_game: "Game cancelled",
  remove_photo: "Photo removed",
  rename_court: "Court renamed",
};

function when(at) {
  return new Date(at).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Where CourtLink's reviewers see reports and act on them. Only admins can open it.
export default function AdminReports() {
  const auth = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = ["claims", "pioneers"].includes(params.get("tab"))
    ? params.get("tab")
    : "reports";
  const [status, setStatus] = useState("open");
  const [state, setState] = useState({ loading: true, reports: [], error: "" });
  useTitle(
    tab === "claims"
      ? "Pioneer claims"
      : tab === "pioneers"
        ? "Pioneers"
        : "Reports",
  );

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("admin_reports", {
      p_status: status,
    });
    setState({
      loading: false,
      reports: Array.isArray(data) ? data : [],
      error: error ? "Reports didn't load. Try again." : "",
    });
  }, [status]);

  useEffect(() => {
    if (auth.isAdmin && tab === "reports") load();
  }, [auth.isAdmin, load, tab]);

  if (!auth.ready || auth.profileLoading)
    return (
      <div className="page">
        <div className="skeleton" />
      </div>
    );
  if (!auth.isAdmin) return <NotFound what="page" />;

  return (
    <div className="page">
      <BackButton />
      <h1 className="page-title">Review</h1>
      <nav className="admin-tabs" aria-label="What to review">
        {[
          ["reports", "Reports"],
          ["claims", "Pioneer claims"],
          ["pioneers", "Pioneers"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={
              tab === key
                ? "btn btn-primary btn-small"
                : "btn btn-secondary btn-small"
            }
            aria-current={tab === key ? "page" : undefined}
            onClick={() =>
              setParams(key === "reports" ? {} : { tab: key }, {
                replace: true,
              })
            }
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "claims" && <ClaimsTab />}
      {tab === "pioneers" && <PioneersTab />}
      {tab === "reports" && (
        <>
          <div className="chip-row">
            <Chip on={status === "open"} onClick={() => setStatus("open")}>
              Open
            </Chip>
            <Chip on={status === "all"} onClick={() => setStatus("all")}>
              All
            </Chip>
          </div>
          {state.error && <p className="form-error">{state.error}</p>}
          {state.loading ? (
            <div className="skeleton" />
          ) : state.reports.length === 0 ? (
            <p className="muted">
              {status === "open" ? "No open reports." : "No reports yet."}
            </p>
          ) : (
            state.reports.map((r) => (
              <ReportCard key={r.id} report={r} onChange={load} />
            ))
          )}
        </>
      )}
    </div>
  );
}

function ReportCard({ report: r, onChange }) {
  const data = useData();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const t = r.target;
  const open = r.status === "open";

  async function act(action, value) {
    setBusy(action);
    setError("");
    try {
      if (action === "remove_photo" && t?.photo_path)
        await deletePhoto(t.photo_path);
      const { error: err } = await supabase.rpc("admin_act", {
        p_report: r.id,
        p_action: action,
        p_value: value ?? null,
        p_note: note.trim() || null,
      });
      if (err) throw err;
      setConfirm("");
      if (["cancel_game", "remove_photo", "rename_court"].includes(action))
        data.reload();
      await onChange();
    } catch (e) {
      setError(friendlyDbError(e, "That didn't go through. Try again."));
    }
    setBusy("");
  }

  async function unsuspend(player) {
    setBusy("unsuspend");
    setError("");
    const { error: err } = await supabase.rpc("admin_unsuspend", {
      p_player: player,
    });
    if (err)
      setError(friendlyDbError(err, "That didn't go through. Try again."));
    else await onChange();
    setBusy("");
  }

  // A button that asks once more before doing something hard to undo.
  function Danger({ id, label, confirmLabel, value }) {
    if (confirm !== id) {
      return (
        <button
          type="button"
          className="btn btn-secondary btn-quiet-danger"
          disabled={Boolean(busy)}
          onClick={() => setConfirm(id)}
        >
          {label}
        </button>
      );
    }
    return (
      <span className="admin-actions">
        <button
          type="button"
          className="btn btn-danger"
          disabled={Boolean(busy)}
          onClick={() => act(id.split(":")[0], value)}
        >
          {busy ? "Working…" : confirmLabel}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setConfirm("")}
        >
          Cancel
        </button>
      </span>
    );
  }

  const nameOf = (id) =>
    id === t?.organizer_id
      ? t?.organizer
      : id === t?.player_id
        ? t?.player
        : "Former player";

  return (
    <article
      className="card admin-report"
      aria-label={`${KIND_LABEL[r.target_kind]} report`}
    >
      <div className="admin-report-head">
        <strong>
          {KIND_LABEL[r.target_kind]}: {REASON_LABEL[r.reason]}
        </strong>
        <span className="muted">{when(r.created_at)}</span>
        <span className="muted">from {r.reporter || "a former player"}</span>
        {!open && (
          <span className="pill">{ACTION_LABEL[r.action] || r.status}</span>
        )}
      </div>
      {r.details && <p style={{ margin: 0 }}>“{r.details}”</p>}
      {r.note && (
        <p className="muted" style={{ margin: 0 }}>
          Note: {r.note}
        </p>
      )}

      {!t && <p className="muted">What was reported no longer exists.</p>}

      {t && r.target_kind === "player" && (
        <p style={{ margin: 0 }}>
          <Link to={`/players/${r.target_id}`}>{t.name}</Link> ·{" "}
          {t.account_type === "teen" ? "Teen" : "Adult"} ·{" "}
          {t.account_status === "suspended" ? "Suspended" : "Active"}
          {t.bio && <span className="muted"> · Bio: {t.bio}</span>}
        </p>
      )}
      {t && r.target_kind === "game" && (
        <p style={{ margin: 0 }}>
          <Link to={`/games/${r.target_id}`}>
            {t.court || "Unknown court"}, {when(t.starts_at)}
          </Link>{" "}
          · by {t.host_name || "Former player"} ·{" "}
          {t.status === "cancelled" ? "Cancelled" : "Open"}
          {t.organizer_status === "suspended" && " · Organizer suspended"}
        </p>
      )}
      {t && r.target_kind === "court" && (
        <div
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          {t.photo_path && (
            <img
              src={photoUrl(t.photo_path)}
              alt="The reported court's photo"
              style={{
                width: 120,
                height: 80,
                objectFit: "cover",
                borderRadius: 10,
              }}
            />
          )}
          <p style={{ margin: 0 }}>
            <Link to={`/courts/${r.target_id}`}>{t.name}</Link>
            {t.area && ` · ${t.area}`}
          </p>
        </div>
      )}
      {t && r.target_kind === "chat" && (
        <>
          <p style={{ margin: 0 }}>
            Between {t.organizer || "Former player"} (organizer) and{" "}
            {t.player || "Former player"} (player)
          </p>
          <ol className="admin-messages" aria-label="Chat messages">
            {(t.messages || []).map((m) => (
              <li key={m.id}>
                <span>
                  <strong>{nameOf(m.sender_id)}:</strong>{" "}
                  {m.kind === "text" ? (
                    m.body
                  ) : m.kind === "removed" ? (
                    <em>Removed by CourtLink</em>
                  ) : (
                    <em>{m.kind.replace("_", " ")}</em>
                  )}
                  {m.kind !== "text" && m.kind !== "removed" && m.body
                    ? `: ${m.body}`
                    : ""}
                </span>
                {m.kind !== "removed" && m.body && (
                  <button
                    type="button"
                    className="btn-text"
                    style={{ padding: 0, whiteSpace: "nowrap" }}
                    disabled={Boolean(busy)}
                    onClick={() => act("remove_message", String(m.id))}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      {open && (
        <>
          <label className="visually-hidden" htmlFor={`note-${r.id}`}>
            Note for this report
          </label>
          <input
            id={`note-${r.id}`}
            className="admin-input"
            placeholder="Note (optional, only admins see it)"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="admin-actions">
            {t &&
              r.target_kind === "player" &&
              t.account_status !== "suspended" && (
                <Danger
                  id="suspend"
                  label={`Suspend ${t.name}`}
                  confirmLabel={`Yes, suspend ${t.name}`}
                />
              )}
            {t && r.target_kind === "game" && t.status === "open" && (
              <Danger
                id="cancel_game"
                label="Cancel game"
                confirmLabel="Yes, cancel it"
              />
            )}
            {t &&
              r.target_kind === "game" &&
              t.organizer_id &&
              t.organizer_status !== "suspended" && (
                <Danger
                  id="suspend"
                  label="Suspend organizer"
                  confirmLabel="Yes, suspend organizer"
                />
              )}
            {t && r.target_kind === "court" && t.photo_path && (
              <Danger
                id="remove_photo"
                label="Remove photo"
                confirmLabel="Yes, remove photo"
              />
            )}
            {t &&
              r.target_kind === "chat" &&
              [t.organizer_id, t.player_id]
                .filter(
                  (id) =>
                    id &&
                    (id === t.organizer_id
                      ? t.organizer_status
                      : t.player_status) !== "suspended",
                )
                .map((id) => (
                  <Danger
                    key={id}
                    id={`suspend:${id}`}
                    value={id}
                    label={`Suspend ${nameOf(id)}`}
                    confirmLabel={`Yes, suspend ${nameOf(id)}`}
                  />
                ))}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={Boolean(busy)}
              onClick={() => act("resolve")}
            >
              Close, no action
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={Boolean(busy)}
              onClick={() => act("dismiss")}
            >
              Dismiss
            </button>
          </div>
          {t && r.target_kind === "court" && (
            <form
              className="admin-actions"
              onSubmit={(e) => {
                e.preventDefault();
                act("rename_court", newName);
              }}
            >
              <label className="visually-hidden" htmlFor={`rename-${r.id}`}>
                New court name
              </label>
              <input
                id={`rename-${r.id}`}
                className="admin-input"
                placeholder="New court name"
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-secondary"
                disabled={Boolean(busy) || newName.trim().length < 2}
              >
                Rename court
              </button>
            </form>
          )}
        </>
      )}
      {(t?.account_status === "suspended" ||
        t?.organizer_status === "suspended") && (
        <button
          type="button"
          className="btn-text"
          style={{ alignSelf: "flex-start", padding: 0 }}
          disabled={Boolean(busy)}
          onClick={() =>
            unsuspend(r.target_kind === "player" ? r.target_id : t.organizer_id)
          }
        >
          Unsuspend {r.target_kind === "player" ? t.name : "organizer"}
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
