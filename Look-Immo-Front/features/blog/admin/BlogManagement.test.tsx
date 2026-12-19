// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BlogPost } from '@/types';

vi.mock('@/services/api', () => ({
  blogAPI: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  uploadAPI: { uploadBlogImage: vi.fn() },
}));
vi.mock('@/context/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));

import { blogAPI, uploadAPI } from '@/services/api';
import BlogManagement from './BlogManagement';

const upload = vi.mocked(uploadAPI.uploadBlogImage);
const create = vi.mocked(blogAPI.create);
const updatePost = vi.mocked(blogAPI.update);
const showNotification = vi.fn();
const photo = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'cover.jpg', { type: 'image/jpeg' });

const renderEditor = (blogPosts: BlogPost[] = []) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BlogManagement blogPosts={blogPosts} setBlogPosts={vi.fn()} showNotification={showNotification} />
    </QueryClientProvider>,
  );

const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;
const submit = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')!;

async function openNewPost() {
  const u = userEvent.setup();
  renderEditor();
  await u.click(screen.getByRole('button', { name: /nouvel article/i }));
  await u.type(screen.getByPlaceholderText(/titre accrocheur/i), 'Le marché en 2026');
  await u.type(screen.getByPlaceholderText(/rédigez votre article/i), 'Un contenu assez long pour passer.');
  return u;
}

beforeEach(() => {
  vi.clearAllMocks();
  create.mockResolvedValue({} as never);
  updatePost.mockResolvedValue({} as never);
});
afterEach(cleanup);

describe('blog cover image', () => {
  it('saves the uploaded file URL, never the image data itself', async () => {
    upload.mockResolvedValue({ url: '/uploads/blog/blog-1-2.webp' });
    const u = await openNewPost();

    await u.upload(fileInput(), photo());
    await waitFor(() => expect(submit().disabled).toBe(false));
    await u.click(submit());

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ image: '/uploads/blog/blog-1-2.webp' }));
  });

  it('tells the admin when the upload fails, and saves no image instead of base64', async () => {
    upload.mockRejectedValue(new Error('500'));
    const u = await openNewPost();

    await u.upload(fileInput(), photo());
    await waitFor(() => expect(showNotification).toHaveBeenCalledWith('error', expect.stringMatching(/image/i)));
    await u.click(submit());

    const saved = create.mock.calls[0][0] as { image?: string };
    expect(saved.image ?? '').not.toMatch(/^data:/);
  });

  it('can save an old post that still has a base64 image, leaving that image untouched', async () => {
    const legacy = {
      id: 'b1', title: 'Ancien article', content: 'Un contenu assez long pour passer.', excerpt: '',
      category: 'Marché', image: 'data:image/jpeg;base64,/9j/AAAA', published: true, createdAt: Date.now(),
    } as unknown as BlogPost;
    const u = userEvent.setup();
    renderEditor([legacy]);

    await u.click(screen.getAllByTitle(/modifier/i)[0]);
    await u.click(submit());

    const saved = updatePost.mock.calls[0][1] as Record<string, unknown>;
    expect(saved).not.toHaveProperty('image');
    expect(saved.title).toBe('Ancien article');
  });
});
