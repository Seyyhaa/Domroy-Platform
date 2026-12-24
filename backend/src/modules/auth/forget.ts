import type { ObjectId, Db } from "mongodb";

/**
 * Deletes everything a person added: listings with their photos, alerts and the Telegram link.
 * The account itself goes last, so if something fails here, the person can simply try again.
 */
export async function forgetPerson(db: Db, userId: string) {
  const listings = db.collection<{ _id: ObjectId; owner_id: string | null }>("listings");
  const own = await listings.find({ owner_id: userId }).project({ _id: 1 }).toArray();
  await db.collection("listing_photos").deleteMany({ listing_id: { $in: own.map((l) => l._id) } });
  await listings.deleteMany({ owner_id: userId });
  await db.collection("alerts").deleteMany({ user_id: userId });
  await db.collection<{ _id: string }>("telegram_links").deleteOne({ _id: userId });
  // Password reset links that were not used.
  await db.collection("verification").deleteMany({ value: userId });
}
