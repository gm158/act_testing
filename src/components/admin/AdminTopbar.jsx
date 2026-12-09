export default function AdminTopbar({ title, currentUser }) {
  const date = new Date().toLocaleDateString("en-PH", { dateStyle: "medium" });
  const roleLabels = {
    admin: "Master Admin",
    stall_admin: "Stall Admin",
    staff: "Kitchen Staff",
  };
  const name = currentUser?.name?.trim() || "Account";
  const roleLabel = roleLabels[currentUser?.role] || "Admin";
  const initial = name[0]?.toUpperCase() || "A";

  return (
    <header className="h-[66px] bg-white border-b border-line flex items-center
      gap-[14px] px-[15px] md:px-[30px]">
      <div className="grid gap-[3px]">
        <span className="muted-small">
          HANDATALA / {name.toUpperCase()} · {roleLabel.toUpperCase()}
        </span>
        <strong className="text-[13px]">{title}</strong>
      </div>
      <div className="ml-auto flex items-center gap-[15px] text-[10px] text-muted">
        <span className="hidden md:inline">{date}</span>
        <div className="w-[34px] h-[34px] rounded-full bg-[#e4f4e8]
          text-green font-extrabold grid place-items-center">{initial}</div>
      </div>
    </header>
  );
}