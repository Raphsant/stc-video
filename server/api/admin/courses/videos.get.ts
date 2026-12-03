import { ListObjectsV2Command } from '@aws-sdk/client-s3'
import { VIDEO_EXT } from '~~/shared/utils/videoExt'

// Staff-only: the videos directly inside one folder, for the course editor's
// "add lessons" picker. Unlike /api/videos this lists folders hidden from
// members too: a course's videos usually live in exactly such a folder.
export default defineEventHandler(async (event) => {
  await requireContentManager(event)
  const { prefix = '' } = getQuery(event) as { prefix?: string }
  const { s3, bucket } = createS3Client()

  const keys: string[] = []
  let ContinuationToken: string | undefined
  do {
    const result = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, Delimiter: '/', ContinuationToken }))
    for (const obj of result.Contents ?? []) {
      if (obj.Key && !obj.Key.startsWith('bitacora/') && VIDEO_EXT.test(obj.Key) && (obj.Size ?? 0) > 0) keys.push(obj.Key)
    }
    ContinuationToken = result.IsTruncated ? result.NextContinuationToken : undefined
  } while (ContinuationToken)

  const overrides = await getVideoOverrides(keys)
  return {
    prefix,
    videos: keys
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
      .map(key => ({
        key,
        name: overrides.get(key)?.displayName ?? key.slice(prefix.length).replace(/\.[^/.]+$/, ''),
      })),
  }
})
