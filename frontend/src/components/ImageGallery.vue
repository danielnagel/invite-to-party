<script setup>
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { apiClient } from '../api/client';
import { useToastStore } from '../stores/toast';
import IconSpinner from './icons/IconSpinner.vue';
import IconUpload from './icons/IconUpload.vue';

// Mirrors MAX_FILE_SIZE_BYTES in backend/src/lib/uploads.js - checked here
// too so an oversized file gets a clear message instead of a generic error.
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const props = defineProps({
  partyId: { type: String, required: true },
  // Disables upload/delete (e.g. MODE=demo, see stores/hostAuth.js).
  disabled: { type: Boolean, default: false },
});

const { t } = useI18n();
const toast = useToastStore();

const images = ref([]);
const errorMessage = ref('');
const isUploading = ref(false);
const uploadProgress = ref({ current: 0, total: 0 });
const deletingImageId = ref(null);
const fileInput = ref(null);

async function loadImages() {
  try {
    images.value = await apiClient.get(`/parties/${props.partyId}/images`);
  } catch {
    errorMessage.value = t('imageGallery.errorLoad');
  }
}

function resetFileInput() {
  if (fileInput.value) fileInput.value.value = '';
}

async function handleFileChange(event) {
  const files = Array.from(event.target.files ?? []);
  if (files.length === 0) return;

  const tooLarge = files.filter((file) => file.size > MAX_UPLOAD_BYTES);
  const toUpload = files.filter((file) => file.size <= MAX_UPLOAD_BYTES);
  if (tooLarge.length > 0) {
    toast.error(t('imageGallery.errorTooLarge', tooLarge.length));
  }
  if (toUpload.length === 0) {
    resetFileInput();
    return;
  }

  // One request per file instead of a single multi-file request: keeps the
  // per-request size limits (nginx client_max_body_size, multer) unchanged
  // and lets the remaining images succeed if one of them fails.
  isUploading.value = true;
  uploadProgress.value = { current: 0, total: toUpload.length };
  let uploadedCount = 0;
  try {
    for (const file of toUpload) {
      uploadProgress.value = { ...uploadProgress.value, current: uploadProgress.value.current + 1 };
      try {
        const formData = new FormData();
        formData.append('image', file);
        await apiClient.post(`/parties/${props.partyId}/images`, formData);
        uploadedCount += 1;
      } catch {
        // Counted below; the remaining files are still uploaded.
      }
    }

    if (uploadedCount === toUpload.length) {
      toast.success(t('imageGallery.uploaded', uploadedCount));
    } else if (uploadedCount === 0) {
      toast.error(t('imageGallery.errorUpload', toUpload.length));
    } else {
      toast.error(t('imageGallery.uploadedPartial', { uploaded: uploadedCount, total: toUpload.length }));
    }
    if (uploadedCount > 0) await loadImages();
  } finally {
    isUploading.value = false;
    resetFileInput();
  }
}

async function handleDelete(imageId) {
  deletingImageId.value = imageId;
  try {
    await apiClient.delete(`/parties/${props.partyId}/images/${imageId}`);
    toast.success(t('imageGallery.deleted'));
    await loadImages();
  } catch {
    toast.error(t('imageGallery.errorDelete'));
  } finally {
    deletingImageId.value = null;
  }
}

onMounted(loadImages);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h2 class="text-lg font-semibold">
      {{ t('imageGallery.title') }}
    </h2>

    <p
      v-if="errorMessage"
      class="text-red-400 text-sm"
    >
      {{ errorMessage }}
    </p>

    <div class="flex flex-wrap gap-3">
      <div
        v-for="image in images"
        :key="image.id"
        class="relative w-28 h-28"
      >
        <img
          :src="`/api/images/${image.id}/file`"
          :alt="image.filename"
          class="w-full h-full object-cover rounded"
        >
        <button
          type="button"
          class="absolute top-1 right-1 bg-red-600 text-white rounded-full h-6 w-6 text-xs leading-none hover:bg-red-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          :aria-label="t('imageGallery.deleteImage')"
          :disabled="disabled || deletingImageId === image.id"
          :title="disabled ? t('demoMode.disabledHint') : undefined"
          @click="handleDelete(image.id)"
        >
          <IconSpinner
            v-if="deletingImageId === image.id"
            class="w-3.5 h-3.5 mx-auto"
          />
          <template v-else>
            &times;
          </template>
        </button>
      </div>
      <p
        v-if="images.length === 0"
        class="text-primary/70 text-sm"
      >
        {{ t('imageGallery.empty') }}
      </p>
    </div>

    <!-- The native file input is hidden behind a regular button: its own
         "Choose file" control renders as barely visible plain text on the
         dark background. -->
    <div class="flex flex-col gap-1 self-start">
      <input
        ref="fileInput"
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        class="hidden"
        data-testid="image-upload-input"
        :disabled="isUploading || disabled"
        @change="handleFileChange"
      >
      <button
        type="button"
        class="flex items-center gap-2 bg-accent text-primary rounded px-4 py-2 self-start hover:bg-accent/90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        :disabled="isUploading || disabled"
        :title="disabled ? t('demoMode.disabledHint') : undefined"
        @click="fileInput?.click()"
      >
        <IconSpinner
          v-if="isUploading"
          class="w-4 h-4"
        />
        <IconUpload
          v-else
          class="w-4 h-4"
        />
        <template v-if="!isUploading">
          {{ t('imageGallery.uploadImage') }}
        </template>
        <template v-else-if="uploadProgress.total > 1">
          {{ t('imageGallery.uploadingProgress', uploadProgress) }}
        </template>
        <template v-else>
          {{ t('imageGallery.uploading') }}
        </template>
      </button>
      <p class="text-primary/70 text-sm">
        {{ t('imageGallery.uploadHint') }}
      </p>
    </div>
  </div>
</template>
