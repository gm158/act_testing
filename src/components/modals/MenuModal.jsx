import { useEffect, useRef, useState } from "react";

export default function MenuModal({
  item, menu, setMenu, refreshMenu, onClose, notify, currentUser,
}) {
  const isEdit = !!item;
  const isStallAdmin = currentUser?.role === "stall_admin";
  const [form, setForm] = useState({
    name: item?.name || "",
    category: item?.category || "Meals",
    stall: item?.stall || currentUser?.stall_name || "",
    price: item?.price ?? "",
    stock: item?.stock ?? 0,
    image: item?.image || "",
  });
  const [pasteTarget, setPasteTarget] = useState(false);
  const fileRef = useRef(null);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setField("image", reader.result);
    reader.readAsDataURL(file);
  };

  const handlePaste = (e) => {
    const img = [...(e.clipboardData?.items || [])].find((i) =>
      i.type.startsWith("image/")
    );
    if (!img) return;
    e.preventDefault();
    const file = img.getAsFile();
    const reader = new FileReader();
    reader.onload = () => setField("image", reader.result);
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const focus = () => setPasteTarget(true);
    const blur = () => setPasteTarget(false);
    window.addEventListener("focus", focus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("focus", focus);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      price: Number(form.price),
      stock: Number(form.stock),
    };
    try {
      const res = await fetch(isEdit ? `/api/menu/${encodeURIComponent(item.id)}` : "/api/menu", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return notify(data.error || "Could not save menu item.");
      if (refreshMenu) {
        await refreshMenu();
      } else {
        const saved = { id: data.id, ...payload };
        setMenu(isEdit
          ? menu.map((menuItem) => menuItem.id === item.id ? saved : menuItem)
          : [...menu, saved]);
      }
      notify(isEdit ? "Menu item updated." : "Menu item added.");
      onClose();
    } catch (err) {
      console.error("[menu] save failed:", err);
      notify("Could not save menu item. Check your connection.");
    }
  };

  const inputCls = "border border-[#dce8de] rounded-[9px] px-3 py-[13px] bg-[#fbfdfb] w-full";
  const labelCls = "grid gap-2 font-[650] text-xs";

  return (
    <div className={`fixed inset-0 z-[100] bg-[#071d0f88] grid place-items-center
      p-[18px]`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div onPaste={handlePaste}
        className={`bg-white rounded-[15px] p-[22px] w-full max-w-[480px]
          max-h-[90vh] overflow-auto shadow-[0_20px_70px_#001c0b40]
          ${pasteTarget ? "outline outline-[3px] outline-[#ffb65e] outline-offset-[3px]" : ""}`}>
        <div className="flex justify-between items-start mb-[18px]">
          <div>
            <span className="eyebrow">HANDATALA MANAGEMENT</span>
            <h2 className="text-xl font-bold mt-[6px] mb-0">
              {isEdit ? "Edit menu item" : "Add menu item"}
            </h2>
          </div>
          <button onClick={onClose}
            className="border-0 bg-[#f1f6f2] rounded-lg w-[30px] h-[30px]
              text-[21px] text-[#5b685f]">×</button>
        </div>

        <form onSubmit={submit} className="grid gap-[14px]">
          <label className={labelCls}>
            Menu item name
            <input required value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="e.g. Chicken rice meal" className={inputCls} />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className={labelCls}>
              Category
              <select value={form.category}
                onChange={(e) => setField("category", e.target.value)}
                className={inputCls}>
                <option>Meals</option><option>Snacks</option>
                <option>Drinks</option><option>Desserts</option>
              </select>
            </label>
            <label className={labelCls}>
              Stall name
              <input required value={isStallAdmin ? currentUser.stall_name : form.stall}
                readOnly={isStallAdmin}
                onChange={(e) => setField("stall", e.target.value)}
                placeholder="e.g. Stall 01" className={inputCls} />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className={labelCls}>
              Price (₱)
              <input required type="number" min={0} step={0.01} value={form.price}
                onChange={(e) => setField("price", e.target.value)}
                className={inputCls} />
            </label>
            <label className={labelCls}>
              Available stock
              <input required type="number" min={0} value={form.stock}
                onChange={(e) => setField("stock", e.target.value)}
                className={inputCls} />
            </label>
          </div>

          <div className="grid gap-[10px] p-[10px] border border-dashed
            border-[#cfe0d2] rounded-[9px] bg-[#fbfdfb]">
            {form.image && (
              <img src={form.image} alt="preview"
                className="w-full h-[130px] rounded-lg object-cover bg-[#e9f3eb]" />
            )}
            <div className="flex gap-2 items-center flex-wrap">
              <button type="button" onClick={() => fileRef.current?.click()}
                className="border border-[#dce9df] bg-white text-green-dark
                  rounded-[7px] px-[10px] py-[7px] text-[11px] font-bold">
                Choose file
              </button>
              <input ref={fileRef} type="file" accept="image/*"
                onChange={handleFile} className="hidden" />
              <button type="button" onClick={() => setField("image", "")}
                className="border border-[#dce9df] bg-white text-green-dark
                  rounded-[7px] px-[10px] py-[7px] text-[11px] font-bold">
                Clear image
              </button>
              <span className="text-[10px] text-muted">…or paste an image</span>
            </div>
            <label className={labelCls}>
              Or image URL
              <input type="url" value={form.image.startsWith("data:") ? "" : form.image}
                onChange={(e) => setField("image", e.target.value)}
                placeholder="https://... (optional)" className={inputCls} />
            </label>
          </div>

          <div className="flex justify-end gap-[9px] mt-[7px]">
            <button type="button" onClick={onClose}
              className="btn btn-outline">Cancel</button>
            <button className="btn btn-green">Save menu item</button>
          </div>
        </form>
      </div>
    </div>
  );
}