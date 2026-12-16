export function matchesSignerSlot(
  slotId: string,
  userId?: string,
  roleId?: string
): boolean {
  if (slotId.startsWith("USER:")) {
    return Boolean(userId && slotId === `USER:${userId}`);
  }
  return Boolean(roleId && slotId === roleId);
}
