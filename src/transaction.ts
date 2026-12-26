// Storage is the commit point. A fresh worker always reapplies the committed settings.
export async function commit<T>(
  previous: T,
  next: T,
  apply: (s: T) => Promise<void>,
  save: (s: T) => Promise<void>,
) {
  try {
    await apply(next);
    await save(next);
  } catch (error) {
    try {
      await apply(previous);
    } catch {
      // Keep original failure error visible when rollback also fails.
    }
    throw error;
  }
}
