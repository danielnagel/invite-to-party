import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/vue';
import { createPinia, setActivePinia } from 'pinia';

import ImageGallery from './ImageGallery.vue';
import { useToastStore } from '../stores/toast';
import i18n from '../i18n';

const { apiClient } = vi.hoisted(() => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../api/client', () => ({ apiClient }));

function renderGallery(props = {}) {
  return render(ImageGallery, {
    props: { partyId: 'party-1', ...props },
    global: { plugins: [i18n] },
  });
}

function selectFiles(...files) {
  const input = screen.getByTestId('image-upload-input');
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  return fireEvent.change(input);
}

function fileOfSize(bytes, name = 'photo.png') {
  const file = new File(['x'], name, { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

describe('ImageGallery', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiClient.get.mockReset().mockResolvedValue([]);
    apiClient.post.mockReset();
  });

  it('offers the upload as a real button that opens the file picker', async () => {
    renderGallery();
    const input = screen.getByTestId('image-upload-input');
    const clickSpy = vi.spyOn(input, 'click');

    await fireEvent.click(screen.getByRole('button', { name: 'Upload images' }));

    expect(clickSpy).toHaveBeenCalled();
    expect(screen.getByText(/max\. 20 MB/)).toBeInTheDocument();
  });

  it('disables the upload button in demo mode', () => {
    renderGallery({ disabled: true });

    expect(screen.getByRole('button', { name: 'Upload images' })).toBeDisabled();
  });

  it('uploads a selected image well above the former 8 MB limit', async () => {
    apiClient.post.mockResolvedValueOnce({});
    renderGallery();

    await selectFiles(fileOfSize(15 * 1024 * 1024));

    expect(apiClient.post).toHaveBeenCalledWith('/parties/party-1/images', expect.any(FormData));
  });

  it('rejects an image over 20 MB without uploading it', async () => {
    renderGallery();
    const toast = useToastStore();

    await selectFiles(fileOfSize(20 * 1024 * 1024 + 1));

    expect(apiClient.post).not.toHaveBeenCalled();
    expect(toast.toasts.at(-1)).toEqual(
      expect.objectContaining({ type: 'error', message: 'The image is too large (max. 20 MB).' }),
    );
  });

  it('allows selecting several images at once', () => {
    renderGallery();

    expect(screen.getByTestId('image-upload-input')).toHaveAttribute('multiple');
  });

  it('uploads several selected images one request each and reloads the gallery once', async () => {
    apiClient.post.mockResolvedValue({});
    renderGallery();
    const toast = useToastStore();
    await vi.waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(1));

    await selectFiles(fileOfSize(1024, 'a.png'), fileOfSize(1024, 'b.png'), fileOfSize(1024, 'c.png'));

    await vi.waitFor(() => expect(toast.toasts.at(-1)).toEqual(
      expect.objectContaining({ type: 'success', message: '3 images uploaded.' }),
    ));
    expect(apiClient.post).toHaveBeenCalledTimes(3);
    const uploadedNames = apiClient.post.mock.calls.map(([, formData]) => formData.get('image').name);
    expect(uploadedNames).toEqual(['a.png', 'b.png', 'c.png']);
    expect(apiClient.get).toHaveBeenCalledTimes(2);
  });

  it('skips oversized images but still uploads the others', async () => {
    apiClient.post.mockResolvedValue({});
    renderGallery();
    const toast = useToastStore();

    await selectFiles(
      fileOfSize(1024, 'ok.png'),
      fileOfSize(21 * 1024 * 1024, 'big1.png'),
      fileOfSize(21 * 1024 * 1024, 'big2.png'),
    );

    await vi.waitFor(() => expect(toast.toasts.at(-1)).toEqual(
      expect.objectContaining({ type: 'success', message: 'Image uploaded.' }),
    ));
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(toast.toasts).toContainEqual(expect.objectContaining({
      type: 'error',
      message: '2 images are too large (max. 20 MB) and were skipped.',
    }));
  });

  it('keeps uploading after a failed image and reports the partial result', async () => {
    apiClient.post
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({});
    renderGallery();
    const toast = useToastStore();

    await selectFiles(fileOfSize(1024, 'a.png'), fileOfSize(1024, 'b.png'), fileOfSize(1024, 'c.png'));

    await vi.waitFor(() => expect(toast.toasts.at(-1)).toEqual(
      expect.objectContaining({ type: 'error', message: '2 of 3 images uploaded, the rest failed.' }),
    ));
    expect(apiClient.post).toHaveBeenCalledTimes(3);
  });

  it('reports a failure when none of several images could be uploaded', async () => {
    apiClient.post.mockRejectedValue(new Error('boom'));
    renderGallery();
    const toast = useToastStore();
    await vi.waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(1));

    await selectFiles(fileOfSize(1024, 'a.png'), fileOfSize(1024, 'b.png'));

    await vi.waitFor(() => expect(toast.toasts.at(-1)).toEqual(
      expect.objectContaining({ type: 'error', message: 'Could not upload the images.' }),
    ));
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });
});
