import { useState } from "react";

export default function PasswordChangeForm({ notify }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/orders/users/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not change password");
      setCurrentPassword("");
      setNewPassword("");
      notify("Password changed. Other active sessions have been signed out.");
    } catch (err) {
      notify(err.message || "Could not change password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border border-line rounded-[13px] p-[19px] grid gap-3">
      <h2 className="text-sm font-bold m-0">Change password</h2>
      <label className="grid gap-2 text-xs font-semibold">
        Current password
        <input
          required
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          className="border border-line rounded-lg px-3 py-2"
        />
      </label>
      <label className="grid gap-2 text-xs font-semibold">
        New password (at least 10 characters)
        <input
          required
          type="password"
          minLength={10}
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className="border border-line rounded-lg px-3 py-2"
        />
      </label>
      <button disabled={saving} className="btn btn-green justify-self-start">
        {saving ? "Saving…" : "Update password"}
      </button>
    </form>
  );
}
