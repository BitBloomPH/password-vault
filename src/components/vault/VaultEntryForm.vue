<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { VaultEntry, VaultEntryInput } from '@/types/vault'
import {
  DEFAULT_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  generatePassword,
} from '@/services/crypto/passwordGenerator'
import { describePasswordStrength } from '@/utils/passwordStrength'

const props = defineProps<{
  entry?: VaultEntry | null
}>()

const emit = defineEmits<{
  save: [input: VaultEntryInput, id?: string]
  cancel: []
}>()

const form = reactive<VaultEntryInput>({
  title: '',
  username: '',
  password: '',
  url: '',
  notes: '',
})

const showPassword = ref(false)
const generatorLength = ref(DEFAULT_PASSWORD_LENGTH)
const generatorSymbols = ref(true)
/** The last generated value, so option changes only replace a password we generated. */
const generatedPassword = ref('')
const strength = computed(() => describePasswordStrength(form.password))
const strengthClass = computed(() => {
  if (strength.value?.level === 'strong') return 'text-emerald-700'
  return strength.value?.level === 'fair' ? 'text-amber-700' : 'text-red-600'
})

function generate(): void {
  generatedPassword.value = generatePassword({ length: generatorLength.value, symbols: generatorSymbols.value })
  form.password = generatedPassword.value
}

// Moving the slider or switching symbols makes a new password, unless the user typed their own.
watch([generatorLength, generatorSymbols], () => {
  if (generatedPassword.value && form.password === generatedPassword.value) generate()
})

watch(
  () => props.entry,
  (entry) => {
    form.title = entry?.title ?? ''
    form.username = entry?.username ?? ''
    form.password = entry?.password ?? ''
    form.url = entry?.url ?? ''
    form.notes = entry?.notes ?? ''
    showPassword.value = false
    generatedPassword.value = ''
  },
  { immediate: true },
)

function submit(): void {
  if (!form.title.trim() || !form.password) return
  emit(
    'save',
    {
      title: form.title.trim(),
      username: form.username.trim(),
      password: form.password,
      url: form.url.trim(),
      notes: form.notes.trim(),
    },
    props.entry?.id,
  )
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <div>
      <label class="mb-1 block text-sm font-medium text-slate-700">Name</label>
      <input
        v-model="form.title"
        required
        autocomplete="off"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
        placeholder="e.g. GitHub"
      />
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium text-slate-700">Username / email</label>
      <input
        v-model="form.username"
        autocomplete="off"
        autocapitalize="none"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
      />
    </div>

    <div>
      <label for="entry-password" class="mb-1 block text-sm font-medium text-slate-700">Password</label>
      <div class="flex gap-2">
        <input
          id="entry-password"
          v-model="form.password"
          required
          :type="showPassword ? 'text' : 'password'"
          autocomplete="new-password"
          autocapitalize="none"
          spellcheck="false"
          class="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono outline-none transition focus:border-slate-500"
        />
        <button
          type="button"
          class="rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700"
          :aria-pressed="showPassword"
          @click="showPassword = !showPassword"
        >
          {{ showPassword ? 'Hide' : 'Show' }}
        </button>
      </div>
      <p v-if="strength" class="mt-1 text-xs" :class="strengthClass" data-testid="password-strength">
        {{ strength.label }}
      </p>

      <div class="mt-2 rounded-xl bg-slate-50 p-3">
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            @click="generate"
          >
            Generate
          </button>
          <label for="generator-length" class="text-xs text-slate-600">Length</label>
          <input
            id="generator-length"
            v-model.number="generatorLength"
            type="range"
            :min="MIN_PASSWORD_LENGTH"
            :max="MAX_PASSWORD_LENGTH"
            class="min-w-0 flex-1"
          />
          <span class="w-6 text-right text-xs tabular-nums text-slate-700">{{ generatorLength }}</span>
        </div>
        <label class="mt-2 flex items-center gap-2 text-xs text-slate-600">
          <input v-model="generatorSymbols" type="checkbox" />
          Symbols (!#$%&amp;*+-=?@^_)
        </label>
        <p
          v-if="entry && generatedPassword && form.password === generatedPassword"
          class="mt-2 text-xs leading-5 text-amber-800"
        >
          Saving replaces the stored password. Change it on the website as well.
        </p>
      </div>
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium text-slate-700">Website</label>
      <input
        v-model="form.url"
        type="url"
        inputmode="url"
        autocomplete="off"
        autocapitalize="none"
        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
        placeholder="https://"
      />
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium text-slate-700">Notes</label>
      <textarea
        v-model="form.notes"
        rows="3"
        class="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-slate-500"
      />
    </div>

    <div class="flex gap-2">
      <button
        type="submit"
        class="flex-1 rounded-xl bg-slate-950 px-4 py-2.5 font-semibold text-white active:scale-[0.99]"
      >
        {{ entry ? 'Save changes' : 'Add password' }}
      </button>
      <button
        type="button"
        class="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700"
        @click="emit('cancel')"
      >
        Cancel
      </button>
    </div>
  </form>
</template>
