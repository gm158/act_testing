import { useEffect, useState } from "react";

export default function AdminAccountEditModal({
  currentUser, user, onClose, onSaved, notify,
}) {
  const [role, setRole] = useState(user.role);
  const [stallId, setStallId] = useState(String(user.stall_id || ""));
  const [stalls, setStalls] = useState([]);
  const [loadingStalls, setLoadingStalls] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/menu/stalls")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not load stalls.");
        return data.stalls || [];
      })
      .then((availableStalls) => {
        if (active) setStalls(availableStalls);
      })
      .catch((err) => {
        console.error("[admin] account editor stall list failed:", err);
        if (active) setError(err.message || "Could not load stalls.");
      })
      .finally(() => {
        if (active) setLoadingStalls(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (role !== "admin" && !stallId) {
      setError("Choose a stall for this account.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/users/admins/${user.user_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          stallId: role === "admin" ? null : Number(stallId),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update account.");
      onSaved(data.user);
      if (Number(user.user_id) === Number(currentUser.user_id)) {
        window.location.reload();
        return;
      }
      notify("Account updated.");
      onClose();
    } catch (err) {
      console.error("[admin] account update failed:", err);
      setError(err.message || "Could not update account.");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "border border-[#dce8de] rounded-[9px] px-3 py-[13px] bg-[#fbfdfb] w-full";
  const labelCls = "grid gap-2 font-[650] text-xs";

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#071d0f88] grid place-items-center p-[18px]"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="bg-white rounded-[15px] p-[22px] w-full max-w-[480px] shadow-[0_20px_70px_#001c0b40]">
        <div className="flex justify-between items-start mb-[18px]">
          <div>
            <span className="eyebrow">ACCOUNT MANAGEMENT</span>
            <h2 className="text-xl font-bold mt-[6px] mb-0">Edit account</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border-0 bg-[#f1f6f2] rounded-lg w-[30px] h-[30px] text-[21px] text-[#5b685f]"
          >
            ×
          </button>
        </div>
        <p className="text-xs mb-4">
          <strong>{user.name}</strong><br />
          <span className="text-muted">{user.email}</span>
        </p>
        <form onSubmit={submit} className="grid gap-[14px]">
          <label className={labelCls}>
            Role
            <select
              value={role}
              onChange={(event) => setRole(event.target.value)}
              className={inputCls}
            >
              <option value="admin">Master admin (all stalls)</option>
              <option value="stall_admin">Stall admin</option>
              <option value="staff">Kitchen staff</option>
            </select>
          </label>
          {role !== "admin" && (
            <label className={labelCls}>
              Assigned stall
              <select
                required
                value={stallId}
                disabled={loadingStalls || stalls.length === 0}
                onChange={(event) => setStallId(event.target.value)}
                className={inputCls}
              >
                <option value="">
                  {loadingStalls ? "Loading stalls…" : "Select a stall"}
                </option>
                {stalls.map((stall) => (
                  <option key={stall.id} value={stall.id}>{stall.name}</option>
                ))}
              </select>
            </label>
          )}
          {error && <p className="text-xs text-[#b13434] m-0">{error}</p>}
          {Number(user.user_id) === Number(currentUser.user_id) && role !== "admin" && (
            <p className="text-[10px] text-muted m-0">
              Saving a role change for your own account will reload the app.
            </p>
          )}
          <div className="flex justify-end gap-[9px] mt-[7px]">
            <button type="button" onClick={onClose} className="btn btn-outline">
              Cancel
            </button>
            <button disabled={saving || loadingStalls && role !== "admin"} className="btn btn-green">
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
