import PasswordChangeForm from "../PasswordChangeForm";

export default function ProfilePage({ currentUser, onLogout, notify }) {
  return (
    <>
      <div className="mb-5">
        <span className="eyebrow">YOUR ACCOUNT</span>
        <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] my-[7px]">
          My profile
        </h1>
        <p className="text-muted text-xs">Manage your account and get help.</p>
      </div>

      <div className="bg-white border border-line rounded-[13px] p-[19px]
        flex items-center gap-[15px] mb-[15px]">
        <div className="w-[55px] h-[55px] grid place-items-center rounded-full
          bg-[#e3f5e7] text-green text-[22px] font-extrabold">
          {currentUser.name[0].toUpperCase()}
        </div>
        <div>
          <h2 className="text-base font-bold mb-[5px]">{currentUser.name}</h2>
          <p className="text-[11px] text-muted mb-[7px]">{currentUser.email}</p>
          <span className="status-pill status-green">Customer account</span>
        </div>
      </div>

      <div className="bg-white border border-line rounded-[13px] p-0">
        <div className="settings-item">
          <span className="settings-icon">ⓘ</span>
          <div>
            <strong className="text-xs">About HandaTala</strong>
            <p className="text-[10px] text-muted mt-1 mb-0">
              Campus food ordering made simple.
            </p>
          </div>
        </div>
        <div className="settings-item">
          <span className="settings-icon">☎</span>
          <div>
            <strong className="text-xs">Contact information</strong>
            <p className="text-[10px] text-muted mt-1 mb-0 leading-relaxed">
              Email: support@handatala.com<br />Phone: (055) 000-0000
            </p>
          </div>
        </div>
        <button onClick={onLogout} className="settings-item">
          <span className="settings-icon">↪</span>
          <div>
            <strong className="text-xs">Log out</strong>
            <p className="text-[10px] text-muted mt-1 mb-0">
              Sign out of your account
            </p>
          </div>
        </button>
      </div>
      <div className="mt-4">
        <PasswordChangeForm notify={notify} />
      </div>
    </>
  );
}