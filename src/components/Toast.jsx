export default function Toast({ msg }) {
  return (
    <div
      className={`fixed z-[1000] top-[18px] left-1/2 max-w-[90%] text-center
        bg-[#173d23] text-white px-[18px] py-3 rounded-[10px] shadow-soft
        transition-all duration-250 ease-out
        ${msg ? "opacity-100 -translate-x-1/2 translate-y-0" : "opacity-0 -translate-x-1/2 -translate-y-[130%] pointer-events-none"}`}
    >
      {msg}
    </div>
  );
}