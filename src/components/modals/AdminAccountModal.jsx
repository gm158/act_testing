import { useEffect, useState } from "react";

export default function AdminAccountModal({ currentUser, users, setUsers, onClose, notify }) {
  const stallAdminUser = currentUser.role === "stall_admin";
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: stallAdminUser ? "staff" : "admin",
    stallId: stallAdminUser ? String(currentUser.stall_id || "") : "",
  });
  const [stalls, setStalls] = useState([]);
  const [stallsLoading, setStallsLoading] = useState(true);
  const [stallsError, setStallsError] = useState("");

  useEffect(() => {
    if (currentUser.role !== "admin") return undefined;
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
        console.error("[admin] stall list failed:", err);
        if (active) setStallsError(err.message || "Could not load stalls.");
      })
      .finally(() => {
        if (active) setStallsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.role]);

  const submit = async (e) => {
    e.preventDefault();
    if (form.role !== "admin" && !form.stallId) {
      return notify("Choose the stall for this account.");
    }
    if (users.some((u) => u.email.toLowerCase() === form.email.toLowerCase())) {
      return notify("Email already exists.");
    }
    try {
      const res = await fetch("/api/orders/users/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          stallId: form.role === "admin"
            ? null
            : stallAdminUser ? currentUser.stall_id : Number(form.stallId),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return notify(data.error || "Could not create account.");
      setUsers((currentUsers) => [...currentUsers, data.user]);
      notify(stallAdminUser ? "Kitchen staff account created." : "Account created.");
      onClose();
    } catch (err) {
      console.error("[admin] create account failed:", err);
      notify("Could not create administrator. Check your connection.");
    }
  };

  const inputCls = "border border-[#dce8de] rounded-[9px] px-3 py-[13px] bg-[#fbfdfb] w-full";
  const labelCls = "grid gap-2 font-[650] text-xs";
  const roleLabel = form.role === "staff"
    ? "kitchen staff"
    : form.role === "stall_admin"
    ? "stall admin"
    : "master admin";

  return (
    <div className="fixed inset-0 z-[100] bg-[#071d0f88] grid place-items-center p-[18px]"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-[15px] p-[22px] w-full max-w-[480px]
        max-h-[90vh] overflow-auto shadow-[0_20px_70px_#001c0b40]">
        <div className="flex justify-between items-start mb-[18px]">
          <div>
            <span className="eyebrow">ACCOUNT MANAGEMENT</span>
            <h2 className="text-xl font-bold mt-[6px] mb-0">Add {roleLabel}</h2>
          </div>
          <button onClick={onClose}
            className="border-0 bg-[#f1f6f2] rounded-lg w-[30px] h-[30px]
              text-[21px] text-[#5b685f]">×</button>
        </div>

        <form onSubmit={submit} className="grid gap-[14px]">
          <label className={labelCls}>
            Full name
            <input required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputCls} />
          </label>
          <label className={labelCls}>
            Email address
            <input required type="email" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputCls} />
          </label>
          {stallAdminUser ? (
            <label className={labelCls}>
              Role
              <input value="Kitchen staff" readOnly className={inputCls} />
            </label>
          ) : (
            <label className={labelCls}>
              Role
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className={inputCls}
              >
                <option value="admin">Master admin (all stalls)</option>
                <option value="stall_admin">Stall admin</option>
                <option value="staff">Kitchen staff</option>
              </select>
            </label>
          )}
          {form.role !== "admin" && (
            <label className={labelCls}>
              Assigned stall
              {stallAdminUser ? (
                <input value={currentUser.stall_name || "Your assigned stall"} readOnly className={inputCls} />
              ) : (
                <select
                  required
                  value={form.stallId}
                  disabled={stallsLoading || stalls.length === 0}
                  onChange={(e) => setForm({ ...form, stallId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">
                    {stallsLoading ? "Loading stalls…" : "Select a stall"}
                  </option>
                  {stalls.map((stall) => (
                    <option key={stall.id} value={stall.id}>{stall.name}</option>
                  ))}
                </select>
              )}
              {!stallAdminUser && !stallsLoading && stalls.length === 0 && (
                <small className="text-[#b13434]">
                          {stallsError || "Add a menu item for the stall before assigning an account."}
                </small>
              )}
            </label>
          )}
          <label className={labelCls}>
            Temporary password
            <input required type="password" minLength={10} value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className={inputCls} />
          </label>
          <div className="flex justify-end gap-[9px] mt-[7px]">
            <button type="button" onClick={onClose}
              className="btn btn-outline">Cancel</button>
            <button className="btn btn-green">Create account</button>
          </div>
        </form>
      </div>
    </div>
  );
}