import { foodFallback, money } from "../../lib/helpers";

export default function MenuCard({ item, onAdd }) {
  return (
    <article className="bg-white border border-[#e7efe8] rounded-[13px]
      overflow-hidden shadow-[0_3px_12px_#194e2907] min-w-0">
      <img src={item.image || foodFallback}
        onError={(e) => (e.currentTarget.src = foodFallback)}
        alt={item.name} className="food-image !h-[120px] md:!h-[145px]" />
      <div className="p-2 md:p-3">
        <h3 className="text-[11px] md:text-[13px] font-bold leading-[1.35] mb-[6px]">
          {item.name}
        </h3>
        <div className="flex justify-between gap-[6px] items-center">
          <span className="font-extrabold text-green text-[11px] md:text-[13px]">
            {money(item.price)}
          </span>
          <span className="muted-small">{item.stall}</span>
        </div>
        <p className="text-[9px] md:text-[10px] text-[#829087] mt-[7px] mb-[10px]">
          {item.stock} available · {item.stall}
        </p>
        <button
          className="btn btn-green w-full !py-2 !text-[10px] md:!text-[11px]
            !rounded-[7px] disabled:!bg-[#cbd6ce]"
          disabled={item.stock < 1}
          onClick={() => onAdd(item.id)}>
          {item.stock < 1 ? "Out of stock" : "＋ Add to cart"}
        </button>
      </div>
    </article>
  );
}