// PUT /api/progress/:key  { timestamp, duration, completed? }
// Where the viewer is in a video. `completed: true` (sent when a video plays
// to the end) stamps completedAt once; it is never cleared, so a lesson stays
// done when it is watched again.
export default defineEventHandler(async (event) => {
    const {user} = await requireUserSession(event)
    const videoKey = decodeURIComponent(getRouterParam(event, 'key')!)
    const body = await readBody(event)
    const timestamp = Math.max(0, Number(body?.timestamp) || 0)
    const duration = Math.max(0, Number(body?.duration) || 0)

    // One row per (user, video). The duration is data, not part of the key: it
    // used to sit in this filter, where a changed duration matched no row and
    // the upsert then hit the unique index.
    await videoProgress.findOneAndUpdate(
        {userId: user.id, videoKey} as any,
        {$set: {timestamp, duration, ...(body?.completed === true ? {completedAt: new Date()} : {})}} as any,
        {upsert: true},
    )

    return {ok: true}
})
