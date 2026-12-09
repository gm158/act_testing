export default function CustomerTopbar({ name, onAvatarClick, onHomeClick }) {
  return (
    <header
      className="
        [grid-area:topbar]
        h-[57px] md:h-[66px] bg-white border-b border-line
        flex items-center justify-between
        px-[17px] md:px-[max(22px,calc((100%-1180px)/2))]
        md:sticky md:top-0 md:z-20
      "
    >
      <button
        onClick={onHomeClick}
        className="flex items-center gap-[11px] text-green-dark text-[17px] font-extrabold bg-transparent border-0"
      >
        <span className="brand-mark !w-[31px] !h-[31px]">H</span> HandaTala
      </button>
      <div className="flex items-center gap-[15px]">
        <span className="text-muted text-xs">Hello, {name.split(" ")[0]}</span>
        <button
          onClick={onAvatarClick}
          className="w-[34px] h-[34px] rounded-full border-0 bg-[#e4f4e8] text-green font-extrabold"
        >
          {name[0].toUpperCase()}
        </button>
      </div>
    </header>
  );
}