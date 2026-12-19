import { createBlogPostSchema, updateBlogPostSchema } from './blog.schema';

const post = { title: 'Le marché en 2026', content: 'Un contenu assez long.' };
const create = (image: unknown) => createBlogPostSchema.safeParse({ body: { ...post, image } });
const update = (body: Record<string, unknown>) => updateBlogPostSchema.safeParse({ params: { id: 'b1' }, body });

describe('blog image validation', () => {
    it.each([
        ['an uploaded file', '/uploads/blog/blog-1797-123.webp'],
        ['an https URL (cloud storage)', 'https://cdn.example.com/blog/a.webp'],
        ['no image (empty)', ''],
        ['no image (null)', null],
        ['no image (omitted)', undefined],
    ])('accepts %s', (_label, image) => {
        expect(create(image).success).toBe(true);
    });

    it.each([
        ['an inline base64 image', 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='],
        ['a script URL', 'javascript:alert(1)'],
        ['a bare filename', 'photo.jpg'],
    ])('rejects %s', (_label, image) => {
        expect(create(image).success).toBe(false);
    });

    it('applies the same rule on update, and allows updates that leave the image out', () => {
        expect(update({ image: 'data:image/png;base64,iVBORw0KGgo=' }).success).toBe(false);
        expect(update({ title: 'Nouveau titre' }).success).toBe(true);
        expect(update({ image: '/uploads/blog/x.webp' }).success).toBe(true);
    });
});
