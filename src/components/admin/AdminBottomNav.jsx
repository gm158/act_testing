const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "queue", label: "Queue", icon: "▤", badge: true },
  { id: "inventory", label: "Inventory", icon: "▧" },
  { id: "user", label: "Admin", icon: "●" },
];

export default function AdminBottomNav({ active, onChange, activeCount, role }) {
  const visibleNav = role === "admin"
    ? NAV
    : role === "stall_admin"
    ? NAV
    : NAV.filter((item) => ["dashboard", "queue", "inventory"].includes(item.id));
  const navItems = role === "stall_admin" || role === "staff"
    ? [...visibleNav.filter((item) => item.id !== "user"), {
      ...NAV.find((item) => item.id === "user"),
      label: "Account",
    }]
    : visibleNav;
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-orange
      flex justify-around shadow-[0_-4px_18px_#40200012]
      px-[max(10px,calc((100%-520px)/2))] pt-[7px]
      pb-[max(7px,env(safe-area-inset-bottom))]">
      {navItems.map((n) => (
        <button key={n.id} onClick={() => onChange(n.id)}
          className={`relative flex-1 max-w-[130px] flex flex-col items-center
            gap-[2px] py-1 text-[9px] font-semibold text-white
            ${active === n.id
              ? "opacity-100 font-extrabold before:content-[''] before:absolute before:-top-[7px] before:w-6 before:h-[3px] before:bg-white before:rounded-[5px]"
              : "opacity-90"}`}>
          <span className="text-[22px] leading-6">{n.icon}</span>
          {n.label}
          {n.badge && (
            <i className="not-italic absolute top-0 right-[calc(50%-18px)]
              bg-green-dark text-white rounded-[20px] min-w-4 h-4 inline-flex
              items-center justify-center text-[9px] px-1">{activeCount}</i>
          )}
        </button>
      ))}
    </nav>
  );
}