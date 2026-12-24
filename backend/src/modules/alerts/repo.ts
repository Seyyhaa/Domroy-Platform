import { ObjectId, type Db } from "mongodb";
import type { AlertArea, KnownPlace } from "./area.js";

export type AlertDoc = {
  _id: ObjectId;
  user_id: string;
  type: string;
  area: AlertArea;
  area_key: string;
  /** Every place this alert has seen. Nothing is taken out, so a place is announced once. */
  known: KnownPlace[];
  /** The release of the places file that was compared last. */
  release: string;
  /** Set while a server is sending, so two servers never send the same alert. */
  busy_until?: Date;
  created_at: Date;
};

type LinkDoc = {
  /** The account id. */
  _id: string;
  chat_id?: number;
  code_hash?: string;
  code_expires?: Date;
};

const BUSY_MS = 2 * 60 * 1000;

export function alertRepo(db: Db) {
  const alerts = db.collection<AlertDoc>("alerts");
  const links = db.collection<LinkDoc>("telegram_links");
  return {
    ownedBy: (userId: string) =>
      alerts.find({ user_id: userId }).sort({ created_at: 1, _id: 1 }).toArray(),
    count: (userId: string) => alerts.countDocuments({ user_id: userId }),
    findSame: (doc: Pick<AlertDoc, "user_id" | "type" | "area_key">) =>
      alerts.findOne({ user_id: doc.user_id, type: doc.type, area_key: doc.area_key }),
    insert: (doc: AlertDoc) => alerts.insertOne(doc),
    async remove(userId: string, id: string) {
      if (!ObjectId.isValid(id)) return false;
      const result = await alerts.deleteOne({ _id: new ObjectId(id), user_id: userId });
      return result.deletedCount === 1;
    },

    async outdated(release: string, userIds: string[]) {
      const found = await alerts
        .find({ release: { $ne: release }, user_id: { $in: userIds } })
        .project<{ _id: ObjectId }>({ _id: 1 })
        .toArray();
      return found.map((a) => a._id);
    },
    /** Takes an alert to check it, or returns null when another server has it. */
    claim: (id: ObjectId, release: string) =>
      alerts.findOneAndUpdate(
        {
          _id: id,
          release: { $ne: release },
          $or: [{ busy_until: { $exists: false } }, { busy_until: { $lt: new Date() } }],
        },
        { $set: { busy_until: new Date(Date.now() + BUSY_MS) } },
        { returnDocument: "after" },
      ),
    finish: (id: ObjectId, release: string, learned: KnownPlace[]) =>
      alerts.updateOne(
        { _id: id },
        { $set: { release }, $push: { known: { $each: learned } }, $unset: { busy_until: "" } },
      ),
    giveBack: (id: ObjectId) => alerts.updateOne({ _id: id }, { $unset: { busy_until: "" } }),

    link: (userId: string) => links.findOne({ _id: userId }),
    connected: () => links.find({ chat_id: { $exists: true } }).toArray(),
    byChat: (chatId: number) => links.find({ chat_id: chatId }).toArray(),
    saveCode: (userId: string, code_hash: string, code_expires: Date) =>
      links.updateOne({ _id: userId }, { $set: { code_hash, code_expires } }, { upsert: true }),
    /** Works once, and only before the code expires. */
    useCode: (code_hash: string, chatId: number) =>
      links.findOneAndUpdate(
        { code_hash, code_expires: { $gt: new Date() } },
        { $set: { chat_id: chatId }, $unset: { code_hash: "", code_expires: "" } },
        { returnDocument: "after" },
      ),
    forgetChat: (chatId: number) => links.deleteMany({ chat_id: chatId }),
    forgetUser: (userId: string) => links.deleteOne({ _id: userId }),
  };
}
