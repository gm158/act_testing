import { useState } from "react";
import PasswordChangeForm from "../PasswordChangeForm";
import AdminAccountEditModal from "../modals/AdminAccountEditModal";

export default function AdminUserPage({
  currentUser, users = [], setUsers, onAddAdmin, onLogout, notify,
}) {
  const [editingAccount, setEditingAccount] = useState(null);
  const isMasterAdmin = currentUser.role === "admin";
  const isStallAdmin = currentUser.role === "stall_admin";
  const managedAccounts = users.filter(
    (user) => ["admin", "staff", "stall_admin"].includes(user.role)
  );
  const kitchenStaff = users.filter((user) => user.role === "staff");

  if (!isMasterAdmin) {
    return (
      <>
        <div className="mb-[21px]">
          <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] mb-[6px]">
            My Account
          </h1>
          <p className="text-muted text-xs">Manage your account and stall access.</p>
        </div>
        <div className="bg-white border border-line rounded-[11px] p-[17px] max-w-[500px]">
          <h2 className="text-base font-bold mb-[5px]">{currentUser.name}</h2>
          <p className="text-[11px] text-muted mb-[7px]">{currentUser.email}</p>
          <span className="status-pill status-green">
            {isStallAdmin ? "Stall Admin" : "Kitchen Staff"}
            {currentUser.stall_name ? ` · ${currentUser.stall_name}` : " · Unassigned"}
          </span>
        </div>

        {isStallAdmin && (
          <section className="bg-white border border-line rounded-[11px] p-[17px] mt-4 max-w-[600px]">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2 className="text-sm font-bold mb-[5px]">Kitchen staff</h2>
                <p className="text-[10px] text-muted">
                  Staff you add can access only {currentUser.stall_name || "your stall"}.
                </p>
              </div>
              <button onClick={onAddAdmin} className="btn btn-green !py-[9px] !text-[10px]">
                ＋ Add staff
              </button>
            </div>
            {kitchenStaff.map((staff) => (
              <div key={staff.user_id} className="flex items-center justify-between gap-3 border-t border-line py-3">
                <div>
                  <strong className="text-[11px]">{staff.name}</strong>
                  <small className="block text-muted text-[9px] mt-1">{staff.email}</small>
                  <small className="block text-muted text-[9px] mt-1">
                    {staff.stall_name || "Assigned to your stall"}
                  </small>
                </div>
                <span className="status-pill status-green">Kitchen Staff</span>
              </div>
            ))}
            {!kitchenStaff.length && (
              <div className="empty-state">No kitchen staff assigned to your stall yet.</div>
            )}
          </section>
        )}

        <div className="mt-4 max-w-[500px]">
          <PasswordChangeForm notify={notify} />
          <button type="button" onClick={onLogout} className="btn btn-outline mt-3">
            Log out
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-[21px]">
        <div>
          <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] mb-[6px]">
            Admin & System
          </h1>
          <p className="text-muted text-xs">
            Manage administrator access and account settings.
          </p>
        </div>
      </div>

      <div className="bg-white border border-line rounded-[11px] p-[17px]
        flex items-center gap-[14px] max-w-[500px] mb-[15px]">
        <div className="w-[55px] h-[55px] grid place-items-center rounded-full
          bg-[#e3f5e7] text-green text-[22px] font-extrabold">A</div>
        <div>
          <h2 className="text-base font-bold mb-[5px]">{currentUser.name}</h2>
          <p className="text-[11px] text-muted mb-[7px]">{currentUser.email}</p>
          <span className="status-pill status-green">Master Admin</span>
        </div>
      </div>

      <div className="bg-white border border-line rounded-[11px] p-[17px] mb-[15px]">
        <div className="flex justify-between items-start gap-[10px] mb-[15px]">
          <div>
            <h2 className="text-sm font-bold mb-[5px]">Managed accounts</h2>
            <p className="text-[10px] text-muted">
              Assign administrators and kitchen staff to their stalls.
            </p>
          </div>
          <button onClick={onAddAdmin}
            className="btn btn-green !py-[10px] !text-[10px] md:!text-sm">
            ＋ Add account
          </button>
        </div>
        {managedAccounts.map((account) => (
          <div key={account.email} className="border-t border-line py-3">
            <div className="flex items-center justify-between gap-[10px]">
              <div>
                <strong className="text-[11px]">{account.name}</strong>
                <small className="block text-muted text-[9px] mt-1">{account.email}</small>
                {account.role !== "admin" && (
                  <small className="block text-muted text-[9px] mt-1">
                    Assigned to {account.stall_name || "no stall"}
                  </small>
                )}
              </div>
              <span className="status-pill status-green">
                {account.role === "admin"
                  ? "Master Admin"
                  : account.role === "stall_admin" ? "Stall Admin" : "Kitchen Staff"}
              </span>
              <button
                type="button"
                onClick={() => setEditingAccount(account)}
                className="btn btn-outline !py-1 !px-2 !text-[10px]"
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-line rounded-[11px] p-[17px]">
        <h2 className="text-sm font-bold mb-[5px]">About HandaTala</h2>
        <p className="text-[11px] text-muted leading-[1.7] max-w-[600px]">
          HandaTala is a food ordering and point-of-sale prototype for managing
          customer orders, kitchen workflows, and menu inventory.
        </p>
        <button onClick={onLogout} className="btn btn-outline mt-2">Log out</button>
      </div>
      <div className="mt-4">
        <PasswordChangeForm notify={notify} />
      </div>
      {editingAccount && (
        <AdminAccountEditModal
          currentUser={currentUser}
          user={editingAccount}
          onClose={() => setEditingAccount(null)}
          onSaved={(updatedUser) => {
            setUsers((currentUsers) => currentUsers.map((account) =>
              account.user_id === updatedUser.user_id ? updatedUser : account
            ));
          }}
          notify={notify}
        />
      )}
    </>
  );
}
