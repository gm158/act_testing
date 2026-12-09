import { money, statusClass } from "../../lib/helpers";

export default function DashboardPage({ orders, menu, onNavigate }) {
  const active = orders.filter(
    (o) => o.status !== "Completed" && o.status !== "Cancelled"
  );
  const prep = orders.filter((o) => o.status === "Preparing");
  const ready = orders.filter((o) => o.status === "Ready for pickup");
  const low = menu.filter((m) => m.stock <= 5);

  const counts = [
    ["Active", active.length],
    ["Preparing", prep.length],
    ["Ready for pickup", ready.length],
    ["Completed", orders.filter((o) => o.status === "Completed").length],
  ];
  const max = Math.max(1, ...counts.map((x) => x[1]));

  const stats = [
    { label: "Active orders", value: active.length, sub: "Orders being processed", icon: "▣" },
    { label: "Preparing", value: prep.length, sub: "Currently in the kitchen", icon: "◷" },
    { label: "Ready for pickup", value: ready.length, sub: "Waiting for customers", icon: "✓" },
    { label: "Low stock items", value: low.length, sub: "Needs restocking", icon: "!" },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-[21px]">
        <div>
          <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] mb-[6px]">
            Dashboard
          </h1>
          <p className="text-muted text-xs">
            Here's what's happening with your food stalls today.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[9px] md:gap-[13px] mb-[17px]">
        {stats.map((s) => (
          <article key={s.label}
            className="relative bg-white border border-line rounded-[11px] p-[13px] md:p-4 min-w-0">
            <span className="block text-[11px] text-[#66746a]">{s.label}</span>
            <strong className="block text-[23px] md:text-[27px] my-[10px] mb-1
              tracking-[-1px]">{s.value}</strong>
            <small className="text-[9px] text-[#96a198]">{s.sub}</small>
            <b className="absolute right-[15px] top-[15px] w-[29px] h-[29px]
              rounded-lg grid place-items-center bg-mint2 text-green text-[15px]">
              {s.icon}
            </b>
          </article>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[14px] mb-[14px]">
        <section className="bg-white border border-line rounded-[11px] p-[17px]">
          <div className="flex justify-between items-start gap-[10px] mb-[15px]">
            <div>
              <h2 className="text-sm font-bold mb-[5px]">Kitchen queue status</h2>
              <p className="text-[10px] text-muted">Current order distribution</p>
            </div>
            <span className="muted-small">TODAY</span>
          </div>
          <div className="grid gap-[13px]">
            {counts.map(([n, v]) => (
              <div key={n} className="grid grid-cols-[95px_1fr_25px] gap-[10px]
                items-center text-[10px] text-[#647168]">
                <span>{n}</span>
                <div className="h-[7px] bg-[#edf3ee] rounded-[10px] overflow-hidden">
                  <div className="h-full bg-green rounded-[10px]"
                    style={{ width: `${(v / max) * 100}%` }} />
                </div>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-line rounded-[11px] p-[17px]">
          <div className="flex justify-between items-start gap-[10px] mb-[15px]">
            <div>
              <h2 className="text-sm font-bold mb-[5px]">Inventory availability</h2>
              <p className="text-[10px] text-muted">Stock levels across menu items</p>
            </div>
            <button onClick={() => onNavigate("inventory")}
              className="border-0 bg-transparent text-green font-bold text-xs">
              View all →
            </button>
          </div>
          {menu.slice(0, 5).map((m) => (
            <div key={m.id} className="grid grid-cols-[1fr_75px_30px] gap-[9px]
              items-center py-2 border-b border-[#eff3ef] text-[10px]
              last:border-0">
              <strong>{m.name}</strong>
              <div className="h-[7px] bg-[#edf3ee] rounded-[10px] overflow-hidden">
                <div className="h-full bg-green rounded-[10px]"
                  style={{ width: `${Math.min(100, (m.stock / 25) * 100)}%` }} />
              </div>
              <span>{m.stock}</span>
            </div>
          ))}
        </section>
      </div>

      <section className="bg-white border border-line rounded-[11px] p-[17px] mb-5">
        <div className="flex justify-between items-start gap-[10px] mb-[15px]">
          <div>
            <h2 className="text-sm font-bold mb-[5px]">Recent order activity</h2>
            <p className="text-[10px] text-muted">Latest customer orders</p>
          </div>
          <button onClick={() => onNavigate("queue")}
            className="border-0 bg-transparent text-green font-bold text-xs">
            View queue →
          </button>
        </div>
        {orders.length ? (
          orders.slice(0, 5).map((o) => (
            <div key={o.id} className="grid grid-cols-2 md:grid-cols-[1.2fr_1fr_1fr_auto]
              gap-2 md:gap-3 items-center py-3 border-t border-[#eff3ef] text-[10px]">
              <div>
                <strong className="block text-[10px]">{o.id}</strong>
                <small className="text-muted text-[9px]">{o.customer}</small>
              </div>
              <div className="hidden md:block">{o.createdAt}</div>
              <div>
                <span className={`status-pill ${statusClass(o.status)}`}>{o.status}</span>
              </div>
              <strong>{money(o.total)}</strong>
            </div>
          ))
        ) : (
          <div className="empty-state">No recent orders yet.</div>
        )}
      </section>
    </>
  );
}