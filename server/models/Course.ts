import { defineMongooseModel } from '#nuxt/mongoose'

// A course: lessons in a fixed order, grouped in modules. The videos stay
// plain S3 objects like every other video here (the key is the identity); a
// course only says which of them are its lessons and in what order.
//
// `slug` is what stc-billing calls it (services.video_course_slug): buying
// that product is what opens the course to someone who is not a member.
// Read through getCourses() (cached), written by PUT /api/admin/courses/:slug.
export const Course = defineMongooseModel({
  name: 'Course',
  schema: {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    // false = draft: only staff see it, and its lessons follow the normal
    // library rules.
    published: { type: Boolean, default: false },
    modules: {
      type: [
        {
          title: { type: String, required: true },
          lessons: {
            type: [
              {
                s3Key: { type: String, required: true },
                title: { type: String, required: true },
              },
            ],
            default: [],
          },
        },
      ],
      default: [],
    },
  },
  options: { timestamps: true },
})
