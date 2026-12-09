import { useMemo, useState } from "react";
import MenuCard from "./MenuCard";

const CATEGORIES = ["All", "Meals", "Snacks", "Drinks", "Desserts"];

export default function HomePage({ menu, cart, setCart, notify }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [stall, setStall] = useState("all");

  // Safely extract stalls, filtering out any nulls
  const stalls = useMemo(() => [...new Set(menu.map((m) => m.stall).filter(Boolean))], [menu]);

  const items = useMemo(() => {
    const q = search.toLowerCase();
    return menu.filter((m) => {
      // 1. Safety check: ensure properties exist and convert to strings safely
      const itemName = String(m.name || "").toLowerCase();
      const itemStall = String(m.stall || "").toLowerCase();

      // 2. The actual filter logic
      return (
        (category === "All" || m.category === category) &&
        (stall === "all" || m.stall === stall) &&
        (itemName.includes(q) || itemStall.includes(q))
      );
    });
  }, [menu, search, category, stall]);

  const addToCart = (id) => {
    const m = menu.find((x) => x.id === id);
    if (!m || m.stock < 1) return notify("This item is out of stock.");
    const count = cart[id] || 0;
    if (count >= m.stock) return notify("You have reached the available stock.");
    setCart({ ...cart, [id]: count + 1 });
    notify(m.name + " added to cart.");
  };

  return (
    <>
      <div className="bg-gradient-to-r from-[#e8f6eb] to-[#f4fbf5]
        border border-[#e0f0e3] rounded-[13px] md:rounded-[18px]
        px-[19px] md:px-[35px] py-[21px] md:py-[30px]
        flex items-center justify-between mb-6 overflow-hidden">
        <div>
          <span className="eyebrow">HUNGRY? WE'VE GOT YOU.</span>
          <h1 className="text-[22px] md:text-[clamp(23px,3vw,32px)]
            tracking-[-1px] my-[9px] font-bold">
            What are you craving today?
          </h1>
          <p className="text-muted text-[11px] md:text-sm max-w-[240px] md:max-w-none">
            Find your favorite meals from our campus stalls.
          </p>
        </div>
        <div className="text-[52px] md:text-[75px] drop-shadow-[0_8px_7px_#194e2922]">🍔</div>
      </div>

      <div className="flex flex-col md:flex-row gap-[9px] md:gap-3">
        <div className="search-box">
          <span>⌕</span>
          <input type="search" placeholder="Search for food or stall..."
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select value={stall} onChange={(e) => setStall(e.target.value)}
          className="border border-line rounded-[10px] px-[13px] h-10 md:h-auto
            bg-white text-[#536057] min-w-[135px]">
          <option value="all">All stalls</option>
          {stalls.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="flex gap-2 overflow-x-auto py-[14px] md:py-[17px]
        [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CATEGORIES.map((c) => (
          <button key={c}
            className={`chip ${category === c ? "selected" : ""}`}
            onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="flex justify-between items-end mt-2 mb-[17px]">
        <div>
          <h2 className="text-xl font-bold mb-[5px]">Available menu</h2>
          <p className="text-muted text-xs">Fresh picks from our food stalls</p>
        </div>
        <span className="muted-small">{items.length} items</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-[10px] md:gap-[15px]">
        {items.length ? (
          items.map((m) => (
            <MenuCard key={m.id} item={m} onAdd={addToCart} />
          ))
        ) : (
          <div className="empty-state col-span-full">
            <span>🍽️</span>
            No menu items found. Try another search or category.
          </div>
        )}
      </div>
    </>
  );
}