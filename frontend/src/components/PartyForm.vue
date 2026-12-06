<script setup>
import { reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import FormField from './FormField.vue';
import IconPlus from './icons/IconPlus.vue';
import IconSave from './icons/IconSave.vue';
import IconSpinner from './icons/IconSpinner.vue';

const props = defineProps({
  initialData: { type: Object, default: () => ({}) },
  isEditMode: { type: Boolean, default: false },
  // Disables the submit button (e.g. MODE=demo, see stores/hostAuth.js).
  // Fields stay editable so a demo host can still see how the form behaves.
  disabled: { type: Boolean, default: false },
  // True while the parent's request is in flight: blocks double submits and
  // shows a spinner so the host sees the server is working on it.
  busy: { type: Boolean, default: false },
});

const emit = defineEmits(['submit']);
const { t } = useI18n();

function emptyForm() {
  return {
    name: '',
    slug: '',
    event_date: '',
    accept_label: t('partyForm.defaultAcceptLabel'),
    decline_label: t('partyForm.defaultDeclineLabel'),
    info_text: '',
    salutation: '',
  };
}

const form = reactive({ ...emptyForm(), ...props.initialData });

watch(
  () => props.initialData,
  (newData) => {
    Object.assign(form, emptyForm(), newData);
  },
);

function handleSubmit() {
  emit('submit', { ...form });
}
</script>

<template>
  <form
    class="flex flex-col gap-4"
    @submit.prevent="handleSubmit"
  >
    <FormField
      id="name"
      v-model="form.name"
      :label="t('partyForm.name')"
      required
    />
    <!-- Pattern mirrors the backend's SLUG_PATTERN (see
         backend/src/routes/parties.js) - lowercase, digits, single hyphens. -->
    <FormField
      id="slug"
      v-model="form.slug"
      :label="t('partyForm.slug')"
      pattern="[a-z0-9]+(-[a-z0-9]+)*"
      :hint="t('partyForm.slugHint')"
      required
    />
    <FormField
      id="event_date"
      v-model="form.event_date"
      :label="t('partyForm.eventDate')"
      type="date"
      required
    />
    <FormField
      id="salutation"
      v-model="form.salutation"
      :label="t('partyForm.salutation')"
      :hint="t('partyForm.salutationHint')"
    />
    <FormField
      id="info_text"
      v-model="form.info_text"
      :label="t('partyForm.infoText')"
      type="textarea"
      :hint="t('partyForm.infoTextHint')"
    />
    <FormField
      id="accept_label"
      v-model="form.accept_label"
      :label="t('partyForm.acceptLabel')"
    />
    <FormField
      id="decline_label"
      v-model="form.decline_label"
      :label="t('partyForm.declineLabel')"
    />
    <button
      type="submit"
      class="flex items-center gap-2 bg-accent text-primary rounded px-4 py-2 self-start hover:bg-accent/90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      :disabled="disabled || busy"
      :title="disabled ? t('demoMode.disabledHint') : undefined"
    >
      <IconSpinner
        v-if="busy"
        class="w-4 h-4"
      />
      <IconSave
        v-else-if="isEditMode"
        class="w-4 h-4"
      />
      <IconPlus
        v-else
        class="w-4 h-4"
      />
      {{ isEditMode ? t('partyForm.save') : t('partyForm.create') }}
    </button>
  </form>
</template>
