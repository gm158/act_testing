export function canManageMenuStall(user, stallId) {
  if (user?.role === "admin") return true;
  const assignedStallId = Number(user?.stall_id);
  const targetStallId = Number(stallId);
  return user?.role === "stall_admin" &&
    Number.isInteger(assignedStallId) &&
    assignedStallId > 0 &&
    assignedStallId === targetStallId;
}
