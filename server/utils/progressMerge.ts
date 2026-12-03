import { videoProgress } from '../models/VideoProgress'

// A buyer who watched with an email-only account and later connected Discord
// gets a new session id (their Discord id). Their progress follows them: rows
// under the old id move to the new one, and where both ids already have a row
// for a video the newer id's row wins.
export async function adoptProgress(fromId: string, toId: string): Promise<void> {
  if (fromId === toId) return
  try {
    // Casts: nuxt-mongoose types filters loosely (same quirk as the models).
    const rows = await videoProgress.find({ userId: fromId } as any).select('_id').lean()
    for (const row of rows) {
      try {
        await videoProgress.updateOne({ _id: row._id } as any, { $set: { userId: toId } } as any)
      } catch (err: any) {
        if (err?.code === 11000) await videoProgress.deleteOne({ _id: row._id } as any)
        else throw err
      }
    }
  } catch (err: any) {
    console.error('Progress merge failed:', err?.message ?? err)
  }
}
