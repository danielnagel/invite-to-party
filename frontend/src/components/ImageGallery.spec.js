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

function selectFile(file) {
  const input = screen.getByTestId('image-upload-input');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  return fireEvent.change(input);
}

function fileOfSize(bytes) {
  const file = new File(['x'], 'photo.png', { type: 'image/png' });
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

    await fireEvent.click(screen.getByRole('button', { name: 'Upload image' }));

    expect(clickSpy).toHaveBeenCalled();
    expect(screen.getByText(/max\. 20 MB/)).toBeInTheDocument();
  });

  it('disables the upload button in demo mode', () => {
    renderGallery({ disabled: true });

    expect(screen.getByRole('button', { name: 'Upload image' })).toBeDisabled();
  });

  it('uploads a selected image well above the former 8 MB limit', async () => {
    apiClient.post.mockResolvedValueOnce({});
    renderGallery();

    await selectFile(fileOfSize(15 * 1024 * 1024));

    expect(apiClient.post).toHaveBeenCalledWith('/parties/party-1/images', expect.any(FormData));
  });

  it('rejects an image over 20 MB without uploading it', async () => {
    renderGallery();
    const toast = useToastStore();

    await selectFile(fileOfSize(20 * 1024 * 1024 + 1));

    expect(apiClient.post).not.toHaveBeenCalled();
    expect(toast.toasts.at(-1)).toEqual(
      expect.objectContaining({ type: 'error', message: 'The image is too large (max. 20 MB).' }),
    );
  });
});
