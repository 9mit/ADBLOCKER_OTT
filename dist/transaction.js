// Storage is the commit point. A fresh worker always reapplies the committed settings.
export async function commit(previous, next, apply, save) {
    try {
        await apply(next);
        await save(next);
    }
    catch (error) {
        try {
            await apply(previous);
        }
        catch {
            // Keep original failure error visible when rollback also fails.
        }
        throw error;
    }
}
