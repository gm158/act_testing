const NAV = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "orders", label: "My orders", icon: "▣" },
  { id: "cart", label: "Cart", icon: "🛒" },
  { id: "user", label: "User", icon: "●" },
];

export default function CustomerNav({ active, onChange, cartCount }) {
  return (
    <nav
      className="
        fixed bottom-0 left-0 right-0 z-30
        bg-orange flex justify-around
        px-[max(10px,calc((100%-520px)/2))] pt-[7px]
        pb-[max(7px,env(safe-area-inset-bottom))]
        shadow-[0_-4px_18px_#40200012]

        md:static md:[grid-area:sidebar]
        md:sticky md:top-0 md:self-start
        md:h-screen md:w-[230px]
        md:flex-col md:justify-start md:gap-1
        md:px-[14px] md:py-[22px]
        md:bg-gradient-to-b md:from-green-dark md:to-green-deep
        md:border-r md:border-white/10
        md:overflow-y-auto md:z-25
      "
    >
      <div className="hidden md:block text-white font-extrabold text-[17px] tracking-[.2px] px-[10px] pt-1 pb-[22px]">
        HandaTala
      </div>

      {NAV.map((n) => (
        <button
          key={n.id}
          onClick={() => onChange(n.id)}
          className={`
            relative flex-1 max-w-[130px]
            md:max-w-none md:flex-none
            flex flex-col md:flex-row items-center md:justify-start
            gap-[2px] md:gap-3
            px-[2px] md:px-3 py-1 md:py-[11px]
            rounded-none md:rounded-[9px]
            text-[9px] md:text-xs
            font-semibold md:font-normal
            text-white md:text-[#d8ebdc]
            transition
            ${
              active === n.id
                ? "opacity-100 font-extrabold before:content-[''] before:absolute before:-top-[7px] before:w-6 before:h-[3px] before:bg-white before:rounded-[5px] md:before:hidden md:bg-orange md:text-white md:font-extrabold"
                : "opacity-90 md:opacity-100"
            }
          `}
        >
          <span className="text-[22px] leading-6 md:text-[17px] md:leading-none w-auto md:w-5 h-auto md:h-5 text-center">
            {n.icon}
          </span>
          <span>{n.label}</span>
          {n.id === "cart" && (
            <i
              className="
                not-italic absolute md:static top-0 right-[calc(50%-18px)]
                ml-auto bg-green-dark md:bg-white/20 text-white
                rounded-[20px] min-w-4 md:min-w-[18px] h-4 md:h-[18px]
                inline-flex items-center justify-center
                text-[9px] px-1 md:px-[5px]
              "
            >
              {cartCount}
            </i>
          )}
        </button>
      ))}
    </nav>
  );
}