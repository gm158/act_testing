const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "▦", section: "WORKSPACE" },
  { id: "queue", label: "Order queue", icon: "▤", badge: true },
  { id: "inventory", label: "Inventory", icon: "▧" },
  { id: "user", label: "Admin & System", icon: "●", section: "ACCOUNT" },
];

export default function AdminSidebar({ active, onChange, onLogout, activeCount, role }) {
  const visibleNav = role === "admin"
    ? NAV
    : role === "stall_admin"
    ? NAV
    : NAV.filter((item) => ["dashboard", "queue", "inventory"].includes(item.id));
  const navItems = role === "stall_admin" || role === "staff"
    ? [...visibleNav.filter((item) => item.id !== "user"), {
      ...NAV.find((item) => item.id === "user"),
      label: "My Account",
    }]
    : visibleNav;
  return (
    <aside className="hidden md:flex fixed inset-y-0 left-0 z-50 w-[226px] lg:w-[226px]
      bg-gradient-to-b from-green-dark to-[#064a1e] text-white
      px-[14px] py-[23px] flex-col">
      <div className="flex items-center gap-[10px] text-white text-[15px] font-extrabold
        px-2 pb-[34px]">
        <span className="brand-mark !bg-white !text-green !w-[33px] !h-[33px]">H</span>
        <span>HandaTala<small className="block text-[8px] tracking-[1px]
          text-[#b6d9bf] mt-[3px]">ADMIN PANEL</small></span>
      </div>

      {navItems.map((n) => (
        <div key={n.id}>
          {n.section && (
            <div className="text-[9px] tracking-[1.3px] text-[#a4c9ad]
              px-[10px] pb-[10px] mt-[7px]">{n.section}</div>
          )}
          <button onClick={() => onChange(n.id)}
            className={`w-full border-0 text-left flex items-center gap-3
              px-[11px] py-3 rounded-lg text-[11px] mb-[5px] transition
              ${active === n.id
                ? "bg-orange text-white font-extrabold shadow-[0_5px_12px_#002d1333]"
                : "bg-transparent text-[#d8ebdc]"}`}>
            <span className="text-[17px] w-[18px] text-center">{n.icon}</span>
            {n.label}
            {n.badge && (
              <i className="not-italic ml-auto bg-white/20 rounded-[15px] px-[6px] py-[2px] text-[9px]">
                {activeCount}
              </i>
            )}
          </button>
        </div>
      ))}

      <button onClick={onLogout}
        className="mt-auto bg-transparent border-0 text-[#d8ebdc] flex items-center
        gap-3 px-[11px] py-3 rounded-lg text-[11px]">
        <span className="text-[17px] w-[18px] text-center">↪</span> Log out
      </button>
      <div className="text-[9px] text-[#a9cbb1] px-[10px] pt-[14px] border-t border-white/10">
        <span className="inline-block w-[7px] h-[7px] rounded-full bg-[#52d77b] mr-[6px]" />
        System operational
      </div>
    </aside>
  );
}