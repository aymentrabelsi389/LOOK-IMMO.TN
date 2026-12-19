import { z } from 'zod';

// A blog image must be an uploaded file (/uploads/…) or an http(s) URL.
// Inline base64 (data:) images were once saved here by the editor and made
// every page showing the post ~100 KB heavier, with no usable share image.
const blogImage = z
    .string()
    .refine((v) => v === '' || v.startsWith('/uploads/') || /^https?:\/\//i.test(v), {
        message: 'Image must be an uploaded file or an http(s) URL',
    })
    .optional()
    .nullable();

export const createBlogPostSchema = z.object({
    body: z.object({
        title: z.string().min(2, "Title must be at least 2 characters").max(200),
        content: z.string().min(10, "Content must be at least 10 characters"),
        excerpt: z.string().max(1000).optional(),
        image: blogImage,
        category: z.string().optional().default('Actualités'),
        published: z.boolean().optional().default(false),
    }),
});

export const updateBlogPostSchema = z.object({
    params: z.object({
        id: z.string().min(1),
    }),
    body: z.object({
        title: z.string().min(2).max(200).optional(),
        content: z.string().min(10).optional(),
        excerpt: z.string().max(1000).optional(),
        image: blogImage,
        category: z.string().optional(),
        published: z.boolean().optional(),
    }),
});

export type CreateBlogPostDTO = z.infer<typeof createBlogPostSchema>['body'];
export type UpdateBlogPostDTO = z.infer<typeof updateBlogPostSchema>['body'];
